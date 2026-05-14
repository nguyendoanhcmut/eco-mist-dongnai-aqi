import test from 'node:test';
import assert from 'node:assert/strict';
import { getAlternativeRoutes, getRoute } from './routeService.js';
import { DEFAULT_DEMO_DESTINATION, DEFAULT_DEMO_ORIGIN } from '../config.js';

const ORIGIN = { lat: 10.7769, lng: 106.7009 };
const DESTINATION = { lat: 10.7893, lng: 106.7218 };
const TAO_DAN = { lat: 10.7757, lng: 106.6925 };
const LE_VAN_TAM = { lat: 10.7905, lng: 106.6931 };

function jsonResponse(data, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    async json() {
      return data;
    }
  };
}

function osrmRoute({
  coordinates = [
    [ORIGIN.lng, ORIGIN.lat],
    [106.711, 10.783],
    [DESTINATION.lng, DESTINATION.lat]
  ],
  duration = 900,
  distance = 4200,
  steps = [{ name: 'sample road', distance, duration }]
} = {}) {
  return {
    geometry: { type: 'LineString', coordinates },
    duration,
    distance,
    legs: [{ steps }]
  };
}

function osrmResponse(routes) {
  return jsonResponse({ code: 'Ok', routes });
}

function weatherResponse({ aqi = 58, pm25 = 12, pm10 = 22, uv = 4, temp = 29 } = {}) {
  return {
    weather: jsonResponse({
      current: {
        temperature_2m: temp,
        relative_humidity_2m: 68,
        wind_speed_10m: 2.4,
        wind_direction_10m: 170,
        uv_index: uv
      }
    }),
    air: jsonResponse({
      current: {
        us_aqi: aqi,
        pm2_5: pm25,
        pm10,
        nitrogen_dioxide: 18,
        ozone: 40,
        carbon_monoxide: 480
      }
    })
  };
}

function installFetch(handler) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = handler;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

function assertDrawableRoute(route, source = undefined) {
  assert.ok(route, 'route should exist');
  if (source) assert.equal(route.source, source);
  assert.equal(route.geometry?.type, 'LineString');
  assert.ok(route.geometry.coordinates.length >= 2, 'route should have at least two coordinates');
  for (const coordinate of route.geometry.coordinates) {
    assert.equal(coordinate.length >= 2, true);
    assert.equal(Number.isFinite(coordinate[0]), true);
    assert.equal(Number.isFinite(coordinate[1]), true);
  }
  assert.equal(route.distance > 0, true);
  assert.equal(route.duration > 0, true);
  assert.equal(Number.isFinite(route.greenScore), true);
  assert.equal(Number.isFinite(route.comfortScore), true);
  assert.equal(route.greenScore >= 0 && route.greenScore <= 100, true);
  assert.equal(route.comfortScore >= 0 && route.comfortScore <= 100, true);
  assert.equal(typeof route.durationText, 'string');
  assert.equal(typeof route.distanceText, 'string');
  assert.ok(['Rất dễ chịu', 'Dễ chịu', 'Tạm ổn', 'Nên cân nhắc'].includes(route.comfortLabel));
}

function assertPopupRoadOption(route, { label, preference } = {}) {
  assertDrawableRoute(route, 'osrm');
  assert.equal(route.geometry.coordinates.length > 2, true, 'popup route options must use OSRM road geometry');
  assert.equal(route.mode, 'route-candidate');
  if (label) assert.equal(route.label, label);
  if (preference) assert.equal(route.preference, preference);
}

function assertSingleEstimatedCoolRoute(routes) {
  assert.equal(routes.length, 1);
  assertPopupRoadOption(routes[0], { label: 'Tuyến mát ước tính', preference: 'coolest' });
  assert.notEqual(routes[0].label, 'Tuyến nhanh nhất');
  assert.notEqual(routes[0].preference, 'fastest');
}

function assertFallbackEndpoints(route) {
  const coordinates = route.geometry.coordinates;
  assert.deepEqual(coordinates[0], [ORIGIN.lng, ORIGIN.lat]);
  assert.deepEqual(coordinates.at(-1), [DESTINATION.lng, DESTINATION.lat]);
}

test('getAlternativeRoutes builds OSRM URL with normalized fromLng,fromLat;toLng,toLat order', async () => {
  const calls = [];
  const restoreFetch = installFetch(async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).includes('/route/v1/driving/')) {
      return osrmResponse([
        osrmRoute({ duration: 1200 }),
        osrmRoute({ duration: 1500, coordinates: [[ORIGIN.lng, ORIGIN.lat], [106.716, 10.786], [DESTINATION.lng, DESTINATION.lat]] })
      ]);
    }
    if (String(url).includes('air-quality-api.open-meteo.com')) return weatherResponse().air;
    if (String(url).includes('api.open-meteo.com')) return weatherResponse().weather;
    return jsonResponse({ elements: [{ type: 'count' }, { type: 'count' }] });
  });

  try {
    const routes = await getAlternativeRoutes(String(DESTINATION.lat), String(DESTINATION.lng), String(ORIGIN.lat), String(ORIGIN.lng), 'fastest');
    assert.equal(routes.length, 1);
    assertDrawableRoute(routes[0], 'osrm');

    const osrmUrl = calls.find((call) => call.url.includes('/route/v1/driving/'))?.url;
    assert.ok(osrmUrl, 'OSRM request should be made');
    assert.match(osrmUrl, /\/driving\/106\.7009,10\.7769;106\.7218,10\.7893\?/);
    assert.doesNotMatch(osrmUrl, /NaN|undefined|null/);
  } finally {
    restoreFetch();
  }
});

test('route selection chooses fastest duration and coolest highest comfort among valid alternatives', async () => {
  const fastCoordinates = [[ORIGIN.lng, ORIGIN.lat], [106.704, 10.779], [DESTINATION.lng, DESTINATION.lat]];
  const coolCoordinates = [[ORIGIN.lng, ORIGIN.lat], [106.714, 10.787], [DESTINATION.lng, DESTINATION.lat]];
  const restoreFetch = installFetch(async (url) => {
    const href = String(url);
    if (href.includes('/route/v1/driving/')) {
      return osrmResponse([
        osrmRoute({ coordinates: fastCoordinates, duration: 600, distance: 2500 }),
        osrmRoute({ coordinates: coolCoordinates, duration: 780, distance: 3200 })
      ]);
    }
    if (href.includes('air-quality-api.open-meteo.com')) {
      const coolSample = href.includes('latitude=10.787') || href.includes('longitude=106.714');
      return weatherResponse(coolSample ? { aqi: 20, pm25: 4, pm10: 8, uv: 2, temp: 27 } : { aqi: 190, pm25: 65, pm10: 110, uv: 9, temp: 35 }).air;
    }
    if (href.includes('api.open-meteo.com')) {
      const coolSample = href.includes('latitude=10.787') || href.includes('longitude=106.714');
      return weatherResponse(coolSample ? { aqi: 20, pm25: 4, pm10: 8, uv: 2, temp: 27 } : { aqi: 190, pm25: 65, pm10: 110, uv: 9, temp: 35 }).weather;
    }
    return jsonResponse({ elements: [{ type: 'count' }] });
  });

  try {
    const [fastest] = await getAlternativeRoutes(DESTINATION.lat, DESTINATION.lng, ORIGIN.lat, ORIGIN.lng, 'fastest');
    const [coolest] = await getAlternativeRoutes(DESTINATION.lat, DESTINATION.lng, ORIGIN.lat, ORIGIN.lng, 'coolest');

    assertDrawableRoute(fastest, 'osrm');
    assertDrawableRoute(coolest, 'osrm');
    assert.equal(fastest.label, 'Tuyến nhanh nhất');
    assert.equal(fastest.preference, 'fastest');
    assert.equal(coolest.label, 'Tuyến mát ước tính');
    assert.equal(coolest.preference, 'coolest');
    assert.equal(fastest.duration, 600);
    assert.deepEqual(fastest.geometry.coordinates, fastCoordinates);
    assert.deepEqual(coolest.geometry.coordinates, coolCoordinates);
    assert.equal(coolest.comfortScore > fastest.comfortScore, true);
    assert.equal(coolest.aqiAverage < fastest.aqiAverage, true);
  } finally {
    restoreFetch();
  }
});

test('popup route candidate mode returns one estimated cool route from the best practical OSRM alternative', async () => {
  const fastPolluted = [[ORIGIN.lng, ORIGIN.lat], [106.704, 10.779], [106.707, 10.782], [DESTINATION.lng, DESTINATION.lat]];
  const coolGreen = [[ORIGIN.lng, ORIGIN.lat], [106.714, 10.787], [106.716, 10.789], [DESTINATION.lng, DESTINATION.lat]];
  const balancedCool = [[ORIGIN.lng, ORIGIN.lat], [106.718, 10.788], [106.719, 10.786], [DESTINATION.lng, DESTINATION.lat]];
  const restoreFetch = installFetch(async (url, options) => {
    const href = String(url);
    const body = String(options?.body || '');
    if (href.includes('/route/v1/driving/')) {
      return osrmResponse([
        osrmRoute({ coordinates: coolGreen, duration: 700, distance: 2600 }),
        osrmRoute({ coordinates: fastPolluted, duration: 540, distance: 2100 }),
        osrmRoute({ coordinates: balancedCool, duration: 720, distance: 2550 }),
      ]);
    }
    const isCoolGreen = href.includes('latitude=10.787') || href.includes('longitude=106.714') || href.includes('latitude=10.789');
    const isBalancedCool = href.includes('latitude=10.788') || href.includes('longitude=106.718') || href.includes('latitude=10.786');
    if (href.includes('air-quality-api.open-meteo.com')) {
      if (isCoolGreen) return weatherResponse({ aqi: 18, pm25: 4, pm10: 9, uv: 2, temp: 27 }).air;
      if (isBalancedCool) return weatherResponse({ aqi: 44, pm25: 10, pm10: 18, uv: 3, temp: 29 }).air;
      return weatherResponse({ aqi: 185, pm25: 62, pm10: 105, uv: 9, temp: 36 }).air;
    }
    if (href.includes('api.open-meteo.com')) {
      if (isCoolGreen) return weatherResponse({ aqi: 18, pm25: 4, pm10: 9, uv: 2, temp: 27 }).weather;
      if (isBalancedCool) return weatherResponse({ aqi: 44, pm25: 10, pm10: 18, uv: 3, temp: 29 }).weather;
      return weatherResponse({ aqi: 185, pm25: 62, pm10: 105, uv: 9, temp: 36 }).weather;
    }
    if (body.includes('10.787') || body.includes('106.714')) {
      return jsonResponse({ elements: [{ type: 'count', tags: { total: '14', nodes: '10', ways: '3', relations: '1' } }] });
    }
    if (body.includes('10.788') || body.includes('106.718')) {
      return jsonResponse({ elements: [{ type: 'count', tags: { total: '5', nodes: '3', ways: '2', relations: '0' } }] });
    }
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '0' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      DESTINATION.lat,
      DESTINATION.lng,
      ORIGIN.lat,
      ORIGIN.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assertSingleEstimatedCoolRoute(routes);
    assert.deepEqual(routes[0].geometry.coordinates, coolGreen);
    assert.equal(routes[0].duration, 700);
    assert.equal(routes[0].comfortScore > 70, true);
    assert.equal(routes[0].greenScore > 0, true);
    assert.equal(routes.every((route) => route.detourRatio.distance <= 1.35 && route.detourRatio.duration <= 1.35), true);
  } finally {
    restoreFetch();
  }
});

test('popup route candidate mode returns one estimated cool route inside the detour guard', async () => {
  const shortPolluted = [[ORIGIN.lng, ORIGIN.lat], [106.704, 10.779], [106.708, 10.781], [DESTINATION.lng, DESTINATION.lat]];
  const boundedCool = [[ORIGIN.lng, ORIGIN.lat], [106.716, 10.786], [106.717, 10.787], [DESTINATION.lng, DESTINATION.lat]];
  const excessiveGreen = [[ORIGIN.lng, ORIGIN.lat], [106.735, 10.805], [106.736, 10.807], [DESTINATION.lng, DESTINATION.lat]];
  const restoreFetch = installFetch(async (url, options) => {
    const href = String(url);
    const body = String(options?.body || '');
    if (href.includes('/route/v1/driving/')) {
      return osrmResponse([
        osrmRoute({ coordinates: shortPolluted, duration: 600, distance: 2400 }),
        osrmRoute({ coordinates: excessiveGreen, duration: 1100, distance: 3900 }),
        osrmRoute({ coordinates: boundedCool, duration: 780, distance: 3100 }),
      ]);
    }
    const isBoundedCool = href.includes('latitude=10.786') || href.includes('longitude=106.716');
    const isExcessiveGreen = href.includes('latitude=10.805') || href.includes('longitude=106.735');
    if (href.includes('air-quality-api.open-meteo.com')) {
      if (isExcessiveGreen) return weatherResponse({ aqi: 8, pm25: 2, pm10: 4, uv: 1, temp: 25 }).air;
      if (isBoundedCool) return weatherResponse({ aqi: 38, pm25: 8, pm10: 16, uv: 3, temp: 29 }).air;
      return weatherResponse({ aqi: 150, pm25: 48, pm10: 90, uv: 8, temp: 34 }).air;
    }
    if (href.includes('api.open-meteo.com')) {
      if (isExcessiveGreen) return weatherResponse({ aqi: 8, pm25: 2, pm10: 4, uv: 1, temp: 25 }).weather;
      if (isBoundedCool) return weatherResponse({ aqi: 38, pm25: 8, pm10: 16, uv: 3, temp: 29 }).weather;
      return weatherResponse({ aqi: 150, pm25: 48, pm10: 90, uv: 8, temp: 34 }).weather;
    }
    if (body.includes('10.805') || body.includes('106.735')) {
      return jsonResponse({ elements: [{ type: 'count', tags: { total: '20' } }] });
    }
    if (body.includes('10.786') || body.includes('106.716')) {
      return jsonResponse({ elements: [{ type: 'count', tags: { total: '6' } }] });
    }
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '0' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      DESTINATION.lat,
      DESTINATION.lng,
      ORIGIN.lat,
      ORIGIN.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assertSingleEstimatedCoolRoute(routes);
    assert.deepEqual(routes[0].geometry.coordinates, boundedCool);
    assert.equal(routes.some((route) => JSON.stringify(route.geometry.coordinates) === JSON.stringify(excessiveGreen)), false);
    assert.equal(routes.every((route) => route.detourRatio.distance <= 1.35 && route.detourRatio.duration <= 1.35), true);
  } finally {
    restoreFetch();
  }
});

test('popup route candidate mode labels the only valid road route as estimated cool', async () => {
  const onlyRoadRoute = [[ORIGIN.lng, ORIGIN.lat], [106.704, 10.779], [106.707, 10.782], [DESTINATION.lng, DESTINATION.lat]];
  const restoreFetch = installFetch(async (url) => {
    const href = String(url);
    if (href.includes('/route/v1/driving/')) {
      return osrmResponse([
        osrmRoute({ coordinates: onlyRoadRoute, duration: 700, distance: 2400 }),
        osrmRoute({ coordinates: [[ORIGIN.lng, ORIGIN.lat], [DESTINATION.lng, DESTINATION.lat]], duration: 680, distance: 1800 }),
        osrmRoute({ coordinates: [], duration: 650, distance: 1700 }),
      ]);
    }
    if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse().air;
    if (href.includes('api.open-meteo.com')) return weatherResponse().weather;
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '2' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      DESTINATION.lat,
      DESTINATION.lng,
      ORIGIN.lat,
      ORIGIN.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assertSingleEstimatedCoolRoute(routes);
    assert.deepEqual(routes[0].geometry.coordinates, onlyRoadRoute);
    assert.equal(routes.some((route) => route.source === 'fallback'), false);
  } finally {
    restoreFetch();
  }
});

test('popup route candidate mode skips duplicate geometry and keeps one estimated cool route', async () => {
  const duplicatedRoadRoute = [[ORIGIN.lng, ORIGIN.lat], [106.704, 10.779], [106.707, 10.782], [DESTINATION.lng, DESTINATION.lat]];
  const restoreFetch = installFetch(async (url) => {
    const href = String(url);
    if (href.includes('/route/v1/driving/')) {
      return osrmResponse([
        osrmRoute({ coordinates: duplicatedRoadRoute, duration: 700, distance: 2400 }),
        osrmRoute({ coordinates: duplicatedRoadRoute, duration: 720, distance: 2450 }),
      ]);
    }
    if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse().air;
    if (href.includes('api.open-meteo.com')) return weatherResponse().weather;
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '2' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      DESTINATION.lat,
      DESTINATION.lng,
      ORIGIN.lat,
      ORIGIN.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assertSingleEstimatedCoolRoute(routes);
    assert.deepEqual(routes[0].geometry.coordinates, duplicatedRoadRoute);
  } finally {
    restoreFetch();
  }
});

test('Tao Đàn short park trip omits equal-benefit cool detours', async () => {
  const fastestParkRoute = [[ORIGIN.lng, ORIGIN.lat], [106.6988, 10.7766], [106.6951, 10.7761], [TAO_DAN.lng, TAO_DAN.lat]];
  const fartherEqualBenefit = [[ORIGIN.lng, ORIGIN.lat], [106.7012, 10.7796], [106.6964, 10.7801], [TAO_DAN.lng, TAO_DAN.lat]];
  const restoreFetch = installFetch(async (url) => {
    const href = String(url);
    if (href.includes('/route/v1/driving/')) {
      return osrmResponse([
        osrmRoute({ coordinates: fastestParkRoute, duration: 300, distance: 1200 }),
        osrmRoute({ coordinates: fartherEqualBenefit, duration: 390, distance: 1520 }),
      ]);
    }
    if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse({ aqi: 74, pm25: 16, pm10: 28, uv: 5, temp: 31 }).air;
    if (href.includes('api.open-meteo.com')) return weatherResponse({ aqi: 74, pm25: 16, pm10: 28, uv: 5, temp: 31 }).weather;
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '4' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      TAO_DAN.lat,
      TAO_DAN.lng,
      ORIGIN.lat,
      ORIGIN.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assertSingleEstimatedCoolRoute(routes);
    assert.deepEqual(routes[0].geometry.coordinates, fastestParkRoute);
  } finally {
    restoreFetch();
  }
});

test('Lê Văn Tám candidate mode keeps only unique practical road route for duplicate or weak alternatives', async () => {
  const fastestParkRoute = [[ORIGIN.lng, ORIGIN.lat], [106.6991, 10.7811], [106.6952, 10.7862], [LE_VAN_TAM.lng, LE_VAN_TAM.lat]];
  const duplicateFastest = [[ORIGIN.lng, ORIGIN.lat], [106.6991, 10.7811], [106.6952, 10.7862], [LE_VAN_TAM.lng, LE_VAN_TAM.lat]];
  const weakLongerAlternative = [[ORIGIN.lng, ORIGIN.lat], [106.7044, 10.7838], [106.7018, 10.7892], [LE_VAN_TAM.lng, LE_VAN_TAM.lat]];
  const straightLineFallback = [[ORIGIN.lng, ORIGIN.lat], [LE_VAN_TAM.lng, LE_VAN_TAM.lat]];
  const restoreFetch = installFetch(async (url) => {
    const href = String(url);
    if (href.includes('/route/v1/driving/')) {
      return osrmResponse([
        osrmRoute({ coordinates: fastestParkRoute, duration: 640, distance: 2300 }),
        osrmRoute({ coordinates: duplicateFastest, duration: 650, distance: 2350 }),
        osrmRoute({ coordinates: weakLongerAlternative, duration: 780, distance: 2860 }),
        osrmRoute({ coordinates: straightLineFallback, duration: 610, distance: 2050 }),
      ]);
    }
    if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse({ aqi: 70, pm25: 15, pm10: 25, uv: 4, temp: 30 }).air;
    if (href.includes('api.open-meteo.com')) return weatherResponse({ aqi: 70, pm25: 15, pm10: 25, uv: 4, temp: 30 }).weather;
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '3' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      LE_VAN_TAM.lat,
      LE_VAN_TAM.lng,
      ORIGIN.lat,
      ORIGIN.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assertSingleEstimatedCoolRoute(routes);
    assert.deepEqual(routes[0].geometry.coordinates, fastestParkRoute);
    assert.equal(routes.some((route) => route.source === 'fallback'), false);
  } finally {
    restoreFetch();
  }
});

test('materially cooler distinct OSRM route is selected as the single estimated cool route', async () => {
  const practicalFastest = [[ORIGIN.lng, ORIGIN.lat], [106.7002, 10.7812], [106.6968, 10.7868], [LE_VAN_TAM.lng, LE_VAN_TAM.lat]];
  const materiallyCooler = [[ORIGIN.lng, ORIGIN.lat], [106.7048, 10.7818], [106.7012, 10.7884], [LE_VAN_TAM.lng, LE_VAN_TAM.lat]];
  const restoreFetch = installFetch(async (url, options) => {
    const href = String(url);
    const body = String(options?.body || '');
    if (href.includes('/route/v1/driving/')) {
      return osrmResponse([
        osrmRoute({ coordinates: practicalFastest, duration: 640, distance: 2300 }),
        osrmRoute({ coordinates: materiallyCooler, duration: 735, distance: 2640 }),
      ]);
    }
    const coolSample = href.includes('latitude=10.7818') || href.includes('longitude=106.7048') || href.includes('latitude=10.7884');
    if (href.includes('air-quality-api.open-meteo.com')) {
      return weatherResponse(coolSample ? { aqi: 32, pm25: 6, pm10: 12, uv: 2, temp: 28 } : { aqi: 92, pm25: 24, pm10: 40, uv: 6, temp: 33 }).air;
    }
    if (href.includes('api.open-meteo.com')) {
      return weatherResponse(coolSample ? { aqi: 32, pm25: 6, pm10: 12, uv: 2, temp: 28 } : { aqi: 92, pm25: 24, pm10: 40, uv: 6, temp: 33 }).weather;
    }
    if (body.includes('10.7818') || body.includes('106.7048')) {
      return jsonResponse({ elements: [{ type: 'count', tags: { total: '16', nodes: '12', ways: '4' } }] });
    }
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '1' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      LE_VAN_TAM.lat,
      LE_VAN_TAM.lng,
      ORIGIN.lat,
      ORIGIN.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assertSingleEstimatedCoolRoute(routes);
    assert.deepEqual(routes[0].geometry.coordinates, materiallyCooler);
    assert.notDeepEqual(routes[0].geometry.coordinates, practicalFastest);
    assert.equal(routes[0].comfortScore >= 70, true);
    assert.equal(routes[0].greenScore > 0, true);
    assert.equal(routes[0].detourRatio.distance <= 1.2, true);
    assert.equal(routes[0].detourRatio.duration <= 1.2, true);
  } finally {
    restoreFetch();
  }
});

test('default demo candidate route uses Ga Metro Thảo Điền to HCMUT and returns one estimated cool road route', async () => {
  const defaultDemoRoad = [
    [DEFAULT_DEMO_ORIGIN.lng, DEFAULT_DEMO_ORIGIN.lat],
    [106.728, 10.795],
    [106.702, 10.786],
    [106.679, 10.779],
    [DEFAULT_DEMO_DESTINATION.lng, DEFAULT_DEMO_DESTINATION.lat],
  ];
  const calls = [];
  const restoreFetch = installFetch(async (url, options) => {
    const href = String(url);
    calls.push({ url: href, options });
    if (href.includes('/route/v1/driving/')) {
      return osrmResponse([osrmRoute({ coordinates: defaultDemoRoad, duration: 1780, distance: 9400 })]);
    }
    if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse({ aqi: 52, pm25: 11, pm10: 20, uv: 4, temp: 30 }).air;
    if (href.includes('api.open-meteo.com')) return weatherResponse({ aqi: 52, pm25: 11, pm10: 20, uv: 4, temp: 30 }).weather;
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '8' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      DEFAULT_DEMO_DESTINATION.lat,
      DEFAULT_DEMO_DESTINATION.lng,
      DEFAULT_DEMO_ORIGIN.lat,
      DEFAULT_DEMO_ORIGIN.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assertSingleEstimatedCoolRoute(routes);
    assert.deepEqual(routes[0].geometry.coordinates[0], [DEFAULT_DEMO_ORIGIN.lng, DEFAULT_DEMO_ORIGIN.lat]);
    assert.deepEqual(routes[0].geometry.coordinates.at(-1), [DEFAULT_DEMO_DESTINATION.lng, DEFAULT_DEMO_DESTINATION.lat]);
    const osrmUrl = calls.find((call) => call.url.includes('/route/v1/driving/'))?.url;
    assert.match(osrmUrl, /106\.7406,10\.8012;106\.6578,10\.7724/);
    assert.doesNotMatch(osrmUrl, /106\.7009,10\.7769|B%E1%BA%BFn|Ben/);
  } finally {
    restoreFetch();
  }
});

test('Metro to HCMUT demo route records direct Võ Thị Sáu miss then applies riverside corridor override', async () => {
  const directVoThiSauRoute = [
    [DEFAULT_DEMO_ORIGIN.lng, DEFAULT_DEMO_ORIGIN.lat],
    [106.728, 10.795],
    [106.702, 10.786],
    [106.679, 10.779],
    [DEFAULT_DEMO_DESTINATION.lng, DEFAULT_DEMO_DESTINATION.lat],
  ];
  const corridorRoute = [
    [DEFAULT_DEMO_ORIGIN.lng, DEFAULT_DEMO_ORIGIN.lat],
    [106.714, 10.790],
    [106.6912719, 10.795342],
    [106.6843598, 10.7920995],
    [106.6711195, 10.7880444],
    [106.665, 10.786],
    [DEFAULT_DEMO_DESTINATION.lng, DEFAULT_DEMO_DESTINATION.lat],
  ];
  const calls = [];
  const restoreFetch = installFetch(async (url, options) => {
    const href = String(url);
    calls.push({ url: href, options });
    if (href.includes('/route/v1/driving/')) {
      const waypointCount = href.split('/driving/')[1].split('?')[0].split(';').length;
      if (waypointCount > 2) {
        return osrmResponse([
          osrmRoute({
            coordinates: corridorRoute,
            duration: 1293,
            distance: 14542,
            steps: [
              { name: 'Hoàng Sa', distance: 4300, duration: 360 },
              { name: 'Trường Sa', distance: 2900, duration: 260 },
              { name: 'Cách Mạng Tháng Tám', distance: 1200, duration: 110 },
            ],
          }),
        ]);
      }
      return osrmResponse([
        osrmRoute({
          coordinates: directVoThiSauRoute,
          duration: 866,
          distance: 12513,
          steps: [
            { name: 'Điện Biên Phủ', distance: 5300, duration: 360 },
            { name: 'Võ Thị Sáu', distance: 3600, duration: 260 },
            { name: 'Cách Mạng Tháng Tám', distance: 900, duration: 80 },
          ],
        }),
      ]);
    }
    const body = String(options?.body || '');
    if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse({ aqi: 52, pm25: 11, pm10: 20, uv: 4, temp: 30 }).air;
    if (href.includes('api.open-meteo.com')) return weatherResponse({ aqi: 52, pm25: 11, pm10: 20, uv: 4, temp: 30 }).weather;
    if (body.includes('106.6912719') || body.includes('106.6843598') || body.includes('106.6711195')) {
      return jsonResponse({ elements: [{ type: 'count', tags: { total: '24', ways: '8', nodes: '16' } }] });
    }
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '4' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      DEFAULT_DEMO_DESTINATION.lat,
      DEFAULT_DEMO_DESTINATION.lng,
      DEFAULT_DEMO_ORIGIN.lat,
      DEFAULT_DEMO_ORIGIN.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assertSingleEstimatedCoolRoute(routes);
    const selected = routes[0];
    const stepNames = selected.steps.map((step) => step.name).filter(Boolean);
    assert.deepEqual(selected.geometry.coordinates, corridorRoute);
    assert.equal(stepNames.some((name) => /Hoàng Sa/.test(name)), true);
    assert.equal(stepNames.some((name) => /Trường Sa/.test(name)), true);
    assert.equal(stepNames.some((name) => /Võ Thị Sáu/.test(name)), false);
    assert.equal(selected.source, 'osrm');
    assert.equal(selected.demoCorridorOverride, true);
    assert.equal(selected.demoCorridorEvidence?.preOverrideUsesRiversideCorridor, false);
    assert.equal(selected.demoCorridorEvidence?.preOverrideUsesVoThiSau, true);
    assert.equal(routes.length, 1);

    const osrmCalls = calls.filter((call) => call.url.includes('/route/v1/driving/'));
    assert.equal(osrmCalls.length, 2);
    assert.match(osrmCalls[0].url, /106\.7406,10\.8012;106\.6578,10\.7724/);
    assert.match(osrmCalls[1].url, /106\.7406,10\.8012;106\.6912719,10\.795342;106\.6843598,10\.7920995;106\.6711195,10\.7880444;106\.6578,10\.7724/);
  } finally {
    restoreFetch();
  }
});

test('manual origin near Metro to HCMUT uses selected coordinates and riverside corridor override', async () => {
  const manualNearMetro = { lat: 10.8041, lng: 106.7352 };
  const directVoThiSauRoute = [
    [manualNearMetro.lng, manualNearMetro.lat],
    [106.721, 10.794],
    [106.696, 10.783],
    [DEFAULT_DEMO_DESTINATION.lng, DEFAULT_DEMO_DESTINATION.lat],
  ];
  const corridorRoute = [
    [manualNearMetro.lng, manualNearMetro.lat],
    [106.706, 10.791],
    [106.6912719, 10.795342],
    [106.6843598, 10.7920995],
    [106.6711195, 10.7880444],
    [DEFAULT_DEMO_DESTINATION.lng, DEFAULT_DEMO_DESTINATION.lat],
  ];
  const calls = [];
  const restoreFetch = installFetch(async (url, options) => {
    const href = String(url);
    calls.push({ url: href, options });
    if (href.includes('/route/v1/driving/')) {
      const waypointCount = href.split('/driving/')[1].split('?')[0].split(';').length;
      if (waypointCount > 2) {
        return osrmResponse([
          osrmRoute({
            coordinates: corridorRoute,
            duration: 1410,
            distance: 13400,
            steps: [
              { name: 'Hoàng Sa', distance: 4100, duration: 340 },
              { name: 'Trường Sa', distance: 2800, duration: 250 },
              { name: 'Lý Thường Kiệt', distance: 900, duration: 90 },
            ],
          }),
        ]);
      }
      return osrmResponse([
        osrmRoute({
          coordinates: directVoThiSauRoute,
          duration: 930,
          distance: 11100,
          steps: [
            { name: 'Điện Biên Phủ', distance: 4200, duration: 330 },
            { name: 'Võ Thị Sáu', distance: 3100, duration: 240 },
            { name: 'Lý Thường Kiệt', distance: 900, duration: 80 },
          ],
        }),
      ]);
    }
    const body = String(options?.body || '');
    if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse({ aqi: 54, pm25: 12, pm10: 22, uv: 4, temp: 30 }).air;
    if (href.includes('api.open-meteo.com')) return weatherResponse({ aqi: 54, pm25: 12, pm10: 22, uv: 4, temp: 30 }).weather;
    if (body.includes('106.6912719') || body.includes('106.6843598') || body.includes('106.6711195')) {
      return jsonResponse({ elements: [{ type: 'count', tags: { total: '18', ways: '6', nodes: '12' } }] });
    }
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '3' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      DEFAULT_DEMO_DESTINATION.lat,
      DEFAULT_DEMO_DESTINATION.lng,
      manualNearMetro.lat,
      manualNearMetro.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assertSingleEstimatedCoolRoute(routes);
    const selected = routes[0];
    const stepNames = selected.steps.map((step) => step.name).filter(Boolean);
    assert.deepEqual(selected.geometry.coordinates, corridorRoute);
    assert.deepEqual(selected.geometry.coordinates[0], [manualNearMetro.lng, manualNearMetro.lat]);
    assert.equal(stepNames.some((name) => /Hoàng Sa/.test(name)), true);
    assert.equal(stepNames.some((name) => /Trường Sa/.test(name)), true);
    assert.equal(stepNames.some((name) => /Võ Thị Sáu/.test(name)), false);
    assert.equal(selected.demoCorridorOverride, true);

    const osrmCalls = calls.filter((call) => call.url.includes('/route/v1/driving/'));
    assert.equal(osrmCalls.length, 2);
    assert.match(osrmCalls[0].url, /106\.7352,10\.8041;106\.6578,10\.7724/);
    assert.match(osrmCalls[1].url, /106\.7352,10\.8041;106\.6912719,10\.795342;106\.6843598,10\.7920995;106\.6711195,10\.7880444;106\.6578,10\.7724/);
    assert.doesNotMatch(osrmCalls[1].url, /106\.7406,10\.8012;106\.6912719/);
  } finally {
    restoreFetch();
  }
});

test('manual origin already near HCMUT stays local and does not force riverside corridor', async () => {
  const manualNearHcmut = { lat: 10.7741, lng: 106.6602 };
  const localRoute = [
    [manualNearHcmut.lng, manualNearHcmut.lat],
    [106.6591, 10.7732],
    [DEFAULT_DEMO_DESTINATION.lng, DEFAULT_DEMO_DESTINATION.lat],
  ];
  const calls = [];
  const restoreFetch = installFetch(async (url) => {
    const href = String(url);
    calls.push(href);
    if (href.includes('/route/v1/driving/')) {
      return osrmResponse([
        osrmRoute({
          coordinates: localRoute,
          duration: 220,
          distance: 850,
          steps: [
            { name: 'Lý Thường Kiệt', distance: 540, duration: 150 },
            { name: 'Tô Hiến Thành', distance: 180, duration: 50 },
          ],
        }),
      ]);
    }
    if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse({ aqi: 45, pm25: 8, pm10: 16, uv: 3, temp: 29 }).air;
    if (href.includes('api.open-meteo.com')) return weatherResponse({ aqi: 45, pm25: 8, pm10: 16, uv: 3, temp: 29 }).weather;
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '2' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      DEFAULT_DEMO_DESTINATION.lat,
      DEFAULT_DEMO_DESTINATION.lng,
      manualNearHcmut.lat,
      manualNearHcmut.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assertSingleEstimatedCoolRoute(routes);
    const selected = routes[0];
    const stepNames = selected.steps.map((step) => step.name).filter(Boolean);
    assert.deepEqual(selected.geometry.coordinates, localRoute);
    assert.deepEqual(selected.geometry.coordinates[0], [manualNearHcmut.lng, manualNearHcmut.lat]);
    assert.equal(selected.distance < 1500, true);
    assert.equal(stepNames.some((name) => /Võ Thị Sáu/.test(name)), false);
    assert.equal(stepNames.some((name) => /Hoàng Sa|Trường Sa/.test(name)), false);
    assert.equal(selected.demoCorridorOverride, undefined);

    const osrmCalls = calls.filter((url) => url.includes('/route/v1/driving/'));
    assert.equal(osrmCalls.length, 1);
    assert.match(osrmCalls[0], /106\.6602,10\.7741;106\.6578,10\.7724/);
    assert.doesNotMatch(osrmCalls[0], /106\.6912719|106\.6843598|106\.6711195|106\.7406,10\.8012/);
  } finally {
    restoreFetch();
  }
});

test('non-demo candidate routes do not add Metro-HCMUT corridor waypoints', async () => {
  const calls = [];
  const restoreFetch = installFetch(async (url, options) => {
    const href = String(url);
    calls.push({ url: href, options });
    if (href.includes('/route/v1/driving/')) {
      return osrmResponse([osrmRoute({ duration: 740, distance: 2900 })]);
    }
    if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse().air;
    if (href.includes('api.open-meteo.com')) return weatherResponse().weather;
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '2' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      DESTINATION.lat,
      DESTINATION.lng,
      ORIGIN.lat,
      ORIGIN.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assertSingleEstimatedCoolRoute(routes);
    const osrmCalls = calls.filter((call) => call.url.includes('/route/v1/driving/'));
    assert.equal(osrmCalls.length, 1);
    assert.match(osrmCalls[0].url, /106\.7009,10\.7769;106\.7218,10\.7893/);
    assert.doesNotMatch(osrmCalls[0].url, /106\.6912719,10\.795342|106\.6843598,10\.7920995|106\.6711195,10\.7880444/);
  } finally {
    restoreFetch();
  }
});

test('popup route candidate mode returns no options when OSRM has no road-following geometry', async () => {
  const restoreFetch = installFetch(async (url) => {
    const href = String(url);
    if (href.includes('/route/v1/driving/')) {
      return osrmResponse([
        osrmRoute({ coordinates: [[ORIGIN.lng, ORIGIN.lat], [DESTINATION.lng, DESTINATION.lat]], duration: 680, distance: 1800 }),
        osrmRoute({ coordinates: [], duration: 650, distance: 1700 }),
      ]);
    }
    if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse().air;
    if (href.includes('api.open-meteo.com')) return weatherResponse().weather;
    return jsonResponse({ elements: [{ type: 'count', tags: { total: '2' } }] });
  });

  try {
    const routes = await getAlternativeRoutes(
      DESTINATION.lat,
      DESTINATION.lng,
      ORIGIN.lat,
      ORIGIN.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assert.deepEqual(routes, []);
  } finally {
    restoreFetch();
  }
});

test('popup route candidate mode does not fabricate fallback options when OSRM is unavailable', async () => {
  const restoreFetch = installFetch(async (url) => {
    const href = String(url);
    if (href.includes('/route/v1/driving/')) throw new Error('OSRM unavailable');
    if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse().air;
    if (href.includes('api.open-meteo.com')) return weatherResponse().weather;
    return jsonResponse({ elements: [] });
  });

  try {
    const routes = await getAlternativeRoutes(
      DESTINATION.lat,
      DESTINATION.lng,
      ORIGIN.lat,
      ORIGIN.lng,
      'coolest',
      { candidateMode: 'cool' },
    );

    assert.deepEqual(routes, []);
  } finally {
    restoreFetch();
  }
});

test('OSRM failures, empty routes, timeouts, and malformed geometry return drawable fallback routes', async () => {
  const cases = [
    ['non-OK response', async () => jsonResponse({ message: 'nope' }, { ok: false, status: 503 })],
    ['network rejection', async () => { throw new Error('network down'); }],
    ['empty routes', async () => jsonResponse({ code: 'Ok', routes: [] })],
    ['malformed geometry', async () => osrmResponse([osrmRoute({ coordinates: [] })])],
    ['stalled response', () => new Promise(() => {})]
  ];

  for (const [name, osrmHandler] of cases) {
    await test(name, async () => {
      const restoreFetch = installFetch(async (url) => {
        const href = String(url);
        if (href.includes('/route/v1/driving/')) return osrmHandler();
        if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse().air;
        if (href.includes('api.open-meteo.com')) return weatherResponse().weather;
        return jsonResponse({ elements: [] });
      });

      try {
        const startedAt = performance.now();
        const routes = await getAlternativeRoutes(DESTINATION.lat, DESTINATION.lng, ORIGIN.lat, ORIGIN.lng, 'fastest');
        const elapsed = performance.now() - startedAt;
        assert.equal(routes.length, 1);
        assertDrawableRoute(routes[0], 'fallback');
        assertFallbackEndpoints(routes[0]);
        assert.equal(elapsed < 5000, true, `${name} took ${elapsed}ms`);
      } finally {
        restoreFetch();
      }
    });
  }
});

test('enrichment rejection or slowness preserves valid OSRM geometry with bounded comfort metadata', async () => {
  const validCoordinates = [[ORIGIN.lng, ORIGIN.lat], [106.712, 10.785], [DESTINATION.lng, DESTINATION.lat]];
  const restoreFetch = installFetch(async (url, options) => {
    const href = String(url);
    if (href.includes('/route/v1/driving/')) return osrmResponse([osrmRoute({ coordinates: validCoordinates, duration: 700, distance: 3000 })]);
    if (href.includes('air-quality-api.open-meteo.com')) throw new Error('air quality unavailable');
    if (href.includes('api.open-meteo.com')) return new Promise(() => {});
    if (options?.method === 'POST') return new Promise(() => {});
    return jsonResponse({});
  });

  try {
    const startedAt = performance.now();
    const routes = await getAlternativeRoutes(DESTINATION.lat, DESTINATION.lng, ORIGIN.lat, ORIGIN.lng, 'fastest');
    const elapsed = performance.now() - startedAt;
    assert.equal(routes.length, 1);
    assertDrawableRoute(routes[0], 'osrm');
    assert.deepEqual(routes[0].geometry.coordinates, validCoordinates);
    assert.equal(elapsed < 6500, true, `enrichment fallback took ${elapsed}ms`);
  } finally {
    restoreFetch();
  }
});

test('invalid OSRM alternatives are dropped individually and all-invalid alternatives fall back', async () => {
  const validCoordinates = [[ORIGIN.lng, ORIGIN.lat], [106.718, 10.788], [DESTINATION.lng, DESTINATION.lat]];
  let allInvalid = false;
  const restoreFetch = installFetch(async (url) => {
    const href = String(url);
    if (href.includes('/route/v1/driving/')) {
      return allInvalid
        ? osrmResponse([osrmRoute({ coordinates: [] }), { geometry: { type: 'Point', coordinates: [106.7, 10.7] }, duration: 1, distance: 1 }])
        : osrmResponse([osrmRoute({ coordinates: [] }), osrmRoute({ coordinates: validCoordinates, duration: 800, distance: 3100 })]);
    }
    if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse().air;
    if (href.includes('api.open-meteo.com')) return weatherResponse().weather;
    return jsonResponse({ elements: [{ type: 'count' }, { type: 'count' }, { type: 'count' }] });
  });

  try {
    const [mixed] = await getAlternativeRoutes(DESTINATION.lat, DESTINATION.lng, ORIGIN.lat, ORIGIN.lng, 'fastest');
    assertDrawableRoute(mixed, 'osrm');
    assert.deepEqual(mixed.geometry.coordinates, validCoordinates);

    allInvalid = true;
    const [fallback] = await getAlternativeRoutes(DESTINATION.lat, DESTINATION.lng, ORIGIN.lat, ORIGIN.lng, 'fastest');
    assertDrawableRoute(fallback, 'fallback');
    assertFallbackEndpoints(fallback);
  } finally {
    restoreFetch();
  }
});

test('fallback route survives enrichment rejection and timeout with safe metadata', async () => {
  const restoreFetch = installFetch(async (url, options) => {
    const href = String(url);
    if (href.includes('/route/v1/driving/')) throw new Error('OSRM unavailable');
    if (href.includes('air-quality-api.open-meteo.com')) return Promise.reject(new Error('air unavailable'));
    if (href.includes('api.open-meteo.com')) return new Promise(() => {});
    if (options?.method === 'POST') return new Promise(() => {});
    return jsonResponse({});
  });

  try {
    const startedAt = performance.now();
    const [fallback] = await getAlternativeRoutes(DESTINATION.lat, DESTINATION.lng, ORIGIN.lat, ORIGIN.lng, 'coolest');
    const elapsed = performance.now() - startedAt;
    assertDrawableRoute(fallback, 'fallback');
    assertFallbackEndpoints(fallback);
    assert.equal(elapsed < 5000, true, `fallback enrichment timeout took ${elapsed}ms`);
  } finally {
    restoreFetch();
  }
});

test('fallback route survives stalled OSRM attempts and stalled enrichment within validation budget', async () => {
  const restoreFetch = installFetch(async (url, options) => {
    const href = String(url);
    if (href.includes('/route/v1/driving/')) return new Promise(() => {});
    if (href.includes('air-quality-api.open-meteo.com')) return new Promise(() => {});
    if (href.includes('api.open-meteo.com')) return new Promise(() => {});
    if (options?.method === 'POST') return new Promise(() => {});
    return jsonResponse({});
  });

  try {
    const startedAt = performance.now();
    const [fallback] = await getAlternativeRoutes(DESTINATION.lat, DESTINATION.lng, ORIGIN.lat, ORIGIN.lng, 'coolest');
    const elapsed = performance.now() - startedAt;
    assertDrawableRoute(fallback, 'fallback');
    assertFallbackEndpoints(fallback);
    assert.equal(fallback.geometry.coordinates.length > 1, true);
    assert.equal(elapsed < 5000, true, `combined fallback timeout path took ${elapsed}ms`);
  } finally {
    restoreFetch();
  }
});

test('getRoute returns a drawable fallback when OSRM fails instead of throwing', async () => {
  const cases = [
    ['non-OK response', async () => jsonResponse({ code: 'Error' }, { ok: false, status: 503 })],
    ['network rejection', async () => { throw new Error('network down'); }],
    ['stalled response', () => new Promise(() => {})],
    ['malformed geometry', async () => osrmResponse([osrmRoute({ coordinates: [] })])]
  ];

  for (const [name, osrmHandler] of cases) {
    await test(name, async () => {
      const restoreFetch = installFetch(async (url) => {
        const href = String(url);
        if (href.includes('/route/v1/driving/')) return osrmHandler();
        if (href.includes('air-quality-api.open-meteo.com')) return weatherResponse().air;
        if (href.includes('api.open-meteo.com')) return weatherResponse().weather;
        return jsonResponse({ elements: [] });
      });

      try {
        const startedAt = performance.now();
        const route = await getRoute(ORIGIN.lat, ORIGIN.lng, DESTINATION.lat, DESTINATION.lng);
        const elapsed = performance.now() - startedAt;
        assertDrawableRoute(route, 'fallback');
        assertFallbackEndpoints(route);
        assert.equal(elapsed < 5000, true, `${name} took ${elapsed}ms`);
      } finally {
        restoreFetch();
      }
    });
  }
});
