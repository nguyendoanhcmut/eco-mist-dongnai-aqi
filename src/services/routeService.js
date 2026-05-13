import { API_CONFIG, USER_LOCATION } from '../config.js';
import { getEnvironmentAlongRoute } from './weatherService.js';
import { getGreenScore } from './greenScoreService.js';
import { normalizeRoutePreference } from './routeContract.js';

function formatDistance(meters) { return `${(meters / 1000).toFixed(1)} km`; }
function formatDuration(seconds) { return `${Math.round(seconds / 60)} phút`; }

const HCM_CENTER = { lat: 10.7769, lng: 106.7009 };
const OSRM_TIMEOUT_MS = 2200;
const OSRM_ATTEMPTS = 2;
const ENRICHMENT_TIMEOUT_MS = 3200;
const ROUTE_TOTAL_TIMEOUT_MS = 4400;
const COOL_CANDIDATE_COUNT = 2;
const COOL_DETOUR_MAX_RATIO = 1.35;
const ROUTE_PRIMARY_COLOR = '#34d399';
const ROUTE_CANDIDATE_COLORS = [ROUTE_PRIMARY_COLOR, '#6ee7b7'];

const DEFAULT_ENVIRONMENT = {
  avgTemp: 32,
  avgPM25: 33,
  avgUV: 7,
  avgAQI: 112,
  samples: []
};

function comfortLabel(score) {
  if (score >= 80) return 'Rất dễ chịu';
  if (score >= 65) return 'Dễ chịu';
  if (score >= 45) return 'Tạm ổn';
  return 'Nên cân nhắc';
}

function describeError(error) {
  return error instanceof Error ? error.message : String(error);
}

function toFiniteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function isValidLat(value) {
  return Number.isFinite(value) && value >= -90 && value <= 90;
}

function isValidLng(value) {
  return Number.isFinite(value) && value >= -180 && value <= 180;
}

function normalizePoint(lat, lng, fallback = HCM_CENTER) {
  const numericLat = toFiniteNumber(lat);
  const numericLng = toFiniteNumber(lng);

  if (isValidLat(numericLat) && isValidLng(numericLng)) {
    return { lat: numericLat, lng: numericLng };
  }

  if (isValidLng(numericLat) && isValidLat(numericLng)) {
    return { lat: numericLng, lng: numericLat };
  }

  return { ...fallback };
}

function isCoordinatePair(point) {
  if (!Array.isArray(point) || point.length < 2) return false;
  const lng = toFiniteNumber(point[0]);
  const lat = toFiniteNumber(point[1]);
  return isValidLng(lng) && isValidLat(lat);
}

function normalizeCoordinatePair(point) {
  return [Number(point[0]), Number(point[1])];
}

function normalizeLineString(geometry) {
  if (geometry?.type !== 'LineString' || !Array.isArray(geometry.coordinates)) return null;
  if (geometry.coordinates.length < 2 || !geometry.coordinates.every(isCoordinatePair)) return null;
  return {
    type: 'LineString',
    coordinates: geometry.coordinates.map(normalizeCoordinatePair)
  };
}

function withTimeout(promise, timeoutMs, label) {
  if (timeoutMs <= 0) {
    return Promise.reject(new Error(`${label} không còn thời gian xử lý`));
  }
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(`${label} quá thời gian ${timeoutMs}ms`)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}

function createDeadline(timeoutMs = ROUTE_TOTAL_TIMEOUT_MS) {
  return Date.now() + timeoutMs;
}

function remainingBudgetMs(deadline, fallbackMs) {
  if (!Number.isFinite(deadline)) return fallbackMs;
  return Math.max(0, deadline - Date.now());
}

function boundedTimeoutMs(timeoutMs, deadline) {
  return Math.min(timeoutMs, remainingBudgetMs(deadline, timeoutMs));
}

function safeEnvironment(coordinates = []) {
  const samples = coordinates.map(([lng, lat], index) => ({
    index,
    lat,
    lng,
    temp: DEFAULT_ENVIRONMENT.avgTemp,
    humidity: 74,
    wind_speed: 2.6,
    uv_index: DEFAULT_ENVIRONMENT.avgUV,
    aqi: DEFAULT_ENVIRONMENT.avgAQI,
    pm25: DEFAULT_ENVIRONMENT.avgPM25,
    pm10: 58,
    no2: 24,
    o3: 42,
    source: 'mock'
  }));

  return { ...DEFAULT_ENVIRONMENT, samples };
}

function normalizeEnvironment(environment, coordinates) {
  const fallback = safeEnvironment(coordinates);
  const samples = Array.isArray(environment?.samples) ? environment.samples : fallback.samples;
  return {
    avgTemp: Number.isFinite(Number(environment?.avgTemp)) ? Number(environment.avgTemp) : fallback.avgTemp,
    avgPM25: Number.isFinite(Number(environment?.avgPM25)) ? Number(environment.avgPM25) : fallback.avgPM25,
    avgUV: Number.isFinite(Number(environment?.avgUV)) ? Number(environment.avgUV) : fallback.avgUV,
    avgAQI: Number.isFinite(Number(environment?.avgAQI)) ? Number(environment.avgAQI) : fallback.avgAQI,
    samples
  };
}

function clampScore(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function clampCoordinate(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function calculateComfortScore(environment, route, greenScore = 0) {
  const aqiPenalty = Math.min(45, (environment.avgAQI || 0) * 0.22);
  const pm25Penalty = Math.min(25, (environment.avgPM25 || 0) * 0.55);
  const uvPenalty = Math.min(18, (environment.avgUV || 0) * 1.6);
  const heatPenalty = Math.max(0, (environment.avgTemp || 30) - 30) * 2.2;
  const durationPenalty = Math.min(10, (route.duration || 0) / 900);
  const greenBonus = Math.min(20, greenScore * 0.2);
  return Math.max(0, Math.min(100, Math.round(100 - aqiPenalty - pm25Penalty - uvPenalty - heatPenalty - durationPenalty + greenBonus)));
}

function withComfortMetadata(route, environment, greenScoreValue = 0) {
  const greenScore = clampScore(greenScoreValue);
  const comfortScore = calculateComfortScore(environment, route, greenScore);
  return {
    ...route,
    aqiAverage: Math.round(environment.avgAQI || route.aqiAverage || 0),
    environment,
    greenScore,
    comfortScore,
    comfortLabel: comfortLabel(comfortScore)
  };
}

function withSafeComfort(route) {
  return withComfortMetadata(route, safeEnvironment(route.geometry?.coordinates || []), 0);
}

async function enrichComfort(route, { deadline } = {}) {
  const coordinates = route.geometry?.coordinates || [];
  const enrichmentTimeoutMs = boundedTimeoutMs(ENRICHMENT_TIMEOUT_MS, deadline);
  if (enrichmentTimeoutMs <= 0) return withSafeComfort(route);

  const [environmentResult, greenScoreResult] = await Promise.allSettled([
    withTimeout(getEnvironmentAlongRoute(coordinates), enrichmentTimeoutMs, 'Enrichment Open-Meteo'),
    withTimeout(getGreenScore(coordinates), enrichmentTimeoutMs, 'Enrichment Overpass')
  ]);
  const environment = normalizeEnvironment(
    environmentResult.status === 'fulfilled' ? environmentResult.value : null,
    coordinates
  );
  return withComfortMetadata(route, environment, greenScoreResult.status === 'fulfilled' ? greenScoreResult.value : 0);
}

function haversineMeters(from, to) {
  const earthRadiusM = 6371000;
  const toRadians = (degrees) => degrees * (Math.PI / 180);
  const deltaLat = toRadians(to.lat - from.lat);
  const deltaLng = toRadians(to.lng - from.lng);
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const a = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return earthRadiusM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function interpolatePoint(from, to, ratio, offset = 0) {
  const lat = from.lat + (to.lat - from.lat) * ratio + offset;
  const lng = from.lng + (to.lng - from.lng) * ratio - offset;
  return [clampCoordinate(lng, -180, 180), clampCoordinate(lat, -90, 90)];
}

function buildFallbackCoordinates(from, to, preference = 'fastest', variant = 0) {
  if (normalizeRoutePreference(preference) === 'coolest') {
    const variantOffset = variant * 0.0014;
    return [
      [from.lng, from.lat],
      interpolatePoint(from, to, 0.25, 0.0025 + variantOffset),
      interpolatePoint(from, to, 0.5, 0.0035 - variantOffset / 2),
      interpolatePoint(from, to, 0.75, 0.002 + variantOffset),
      [to.lng, to.lat]
    ];
  }

  return [
    [from.lng, from.lat],
    interpolatePoint(from, to, 0.33),
    interpolatePoint(from, to, 0.66),
    [to.lng, to.lat]
  ];
}

function createFallbackRoute(id, label, from, to, preference, routeFactor, variant = 0) {
  const straightDistance = Math.max(200, haversineMeters(from, to));
  const distance = Math.round(straightDistance * routeFactor);
  const duration = Math.round(distance / 4.8);
  return {
    id,
    label,
    color: ROUTE_PRIMARY_COLOR,
    geometry: { type: 'LineString', coordinates: buildFallbackCoordinates(from, to, preference, variant) },
    duration,
    distance,
    durationText: formatDuration(duration),
    distanceText: formatDistance(distance),
    steps: [],
    aqiAverage: DEFAULT_ENVIRONMENT.avgAQI,
    source: 'fallback'
  };
}

function withDetourRatio(route, baseline) {
  const distanceBaseline = Math.max(1, baseline.distance);
  const durationBaseline = Math.max(1, baseline.duration);
  return {
    ...route,
    detourRatio: {
      distance: Number((route.distance / distanceBaseline).toFixed(3)),
      duration: Number((route.duration / durationBaseline).toFixed(3))
    }
  };
}

function createDetourBaseline(routes) {
  return {
    distance: Math.min(...routes.map((route) => route.distance)),
    duration: Math.min(...routes.map((route) => route.duration))
  };
}

function isWithinDetourGuard(route) {
  return (
    route.detourRatio.distance <= COOL_DETOUR_MAX_RATIO
    && route.detourRatio.duration <= COOL_DETOUR_MAX_RATIO
  );
}

function coolRankValue(route) {
  const environment = route.environment || DEFAULT_ENVIRONMENT;
  return (
    (Number(environment.avgAQI) || DEFAULT_ENVIRONMENT.avgAQI) * 0.36
    + (Number(environment.avgPM25) || DEFAULT_ENVIRONMENT.avgPM25) * 0.58
    + (Number(environment.avgTemp) || DEFAULT_ENVIRONMENT.avgTemp) * 1.45
    + (Number(environment.avgUV) || DEFAULT_ENVIRONMENT.avgUV) * 3.4
    - (Number(route.greenScore) || 0) * 0.52
  );
}

function compareCoolRoutes(first, second) {
  return (
    coolRankValue(first) - coolRankValue(second)
    || (second.greenScore - first.greenScore)
    || (first.duration - second.duration)
    || (first.distance - second.distance)
  );
}

function withCoolCandidateMetadata(route, index, baseline) {
  const labels = ['Tuyến mát nhiều bóng cây', 'Tuyến xanh dịu hơn'];
  return {
    ...withDetourRatio(route, baseline),
    id: `cool-candidate-${index + 1}`,
    label: labels[index] || `Tuyến mát ${index + 1}`,
    color: ROUTE_CANDIDATE_COLORS[index] || ROUTE_PRIMARY_COLOR,
    preference: 'coolest',
    mode: 'cool-candidate'
  };
}

function pickCoolCandidateRoutes(routes, baselineOverride) {
  const validRoutes = routes.filter(Boolean);
  if (!validRoutes.length) return [];

  const baseline = baselineOverride || createDetourBaseline(validRoutes);
  const annotated = validRoutes.map((route) => withDetourRatio(route, baseline));
  const withinDetour = annotated.filter(isWithinDetourGuard);
  const pool = withinDetour.length ? withinDetour : annotated;

  return pool
    .sort((first, second) => {
      const firstOutside = !isWithinDetourGuard(first);
      const secondOutside = !isWithinDetourGuard(second);
      return Number(firstOutside) - Number(secondOutside) || compareCoolRoutes(first, second);
    })
    .slice(0, COOL_CANDIDATE_COUNT)
    .map((route, index) => withCoolCandidateMetadata(route, index, baseline));
}

async function buildFallbackRoutePool(toLat, toLng, fromLat = USER_LOCATION.lat, fromLng = USER_LOCATION.lng, { deadline } = {}) {
  const from = normalizePoint(fromLat, fromLng, USER_LOCATION);
  const to = normalizePoint(toLat, toLng, HCM_CENTER);
  const routes = [
    createFallbackRoute('fastest', 'Tuyến nhanh', from, to, 'fastest', 1.18),
    createFallbackRoute('coolest', 'Tuyến mát', from, to, 'coolest', 1.28),
    createFallbackRoute('coolest-alt', 'Tuyến xanh', from, to, 'coolest', 1.33, 1)
  ];
  return Promise.all(routes.map((route) => enrichComfort(route, { deadline })));
}

function boundFallbackRouteToBaseline(route, baseline) {
  const maxDistance = Math.floor(Math.max(1, baseline.distance) * COOL_DETOUR_MAX_RATIO);
  const maxDuration = Math.floor(Math.max(1, baseline.duration) * COOL_DETOUR_MAX_RATIO);
  const distance = Math.min(route.distance, maxDistance);
  const duration = Math.min(route.duration, maxDuration);
  return {
    ...route,
    distance,
    duration,
    distanceText: formatDistance(distance),
    durationText: formatDuration(duration)
  };
}

async function fallbackRoutes(toLat, toLng, preference = 'fastest', fromLat = USER_LOCATION.lat, fromLng = USER_LOCATION.lng, { deadline, candidateMode } = {}) {
  const enriched = await buildFallbackRoutePool(toLat, toLng, fromLat, fromLng, { deadline });
  if (candidateMode === 'cool') return pickCoolCandidateRoutes(enriched);
  return [pickOptimalRoute(enriched, preference)];
}

async function fetchOsrmRoute(fromLat, fromLng, toLat, toLng, extra = '', { deadline } = {}) {
  const url = `${API_CONFIG.osrm}/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson&steps=true${extra}`;
  let lastError;

  for (let attempt = 1; attempt <= OSRM_ATTEMPTS; attempt += 1) {
    const attemptTimeoutMs = boundedTimeoutMs(OSRM_TIMEOUT_MS, deadline);
    if (attemptTimeoutMs <= 0) break;

    try {
      const response = await withTimeout(fetch(url), attemptTimeoutMs, 'OSRM');
      if (!response.ok) throw new Error(`OSRM trả mã ${response.status}`);
      const jsonTimeoutMs = boundedTimeoutMs(OSRM_TIMEOUT_MS, deadline);
      const data = await withTimeout(response.json(), jsonTimeoutMs, 'OSRM JSON');
      if (data.code !== 'Ok' || !data.routes?.length) throw new Error('OSRM không tìm được đường');
      return data.routes;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error('OSRM không còn thời gian xử lý');
}

function pickOptimalRoute(routes, preference = 'fastest') {
  const validRoutes = routes.filter(Boolean);
  if (!validRoutes.length) return null;
  if (normalizeRoutePreference(preference) === 'coolest') {
    return [...validRoutes].sort((a, b) => (b.comfortScore - a.comfortScore) || (a.duration - b.duration))[0];
  }
  return [...validRoutes].sort((a, b) => (a.duration - b.duration) || (b.comfortScore - a.comfortScore))[0];
}

function createOsrmRoute(route, index) {
  const geometry = normalizeLineString(route.geometry);
  if (!geometry) return null;

  const duration = Number(route.duration);
  const distance = Number(route.distance);
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(distance) || distance <= 0) return null;

  return {
    id: index === 0 ? 'fastest' : 'coolest',
    label: index === 0 ? 'Tuyến nhanh' : 'Tuyến mát',
    color: ROUTE_PRIMARY_COLOR,
    geometry,
    duration,
    distance,
    durationText: formatDuration(duration),
    distanceText: formatDistance(distance),
    steps: route.legs?.[0]?.steps || [],
    aqiAverage: index === 0 ? 132 : 108,
    source: 'osrm'
  };
}

export async function getRoute(fromLat, fromLng, toLat, toLng) {
  const deadline = createDeadline();
  const from = normalizePoint(fromLat, fromLng, USER_LOCATION);
  const to = normalizePoint(toLat, toLng, HCM_CENTER);
  try {
    const [route] = await fetchOsrmRoute(from.lat, from.lng, to.lat, to.lng, '', { deadline });
    const normalized = createOsrmRoute(route, 0);
    if (!normalized) {
      const [fallback] = await fallbackRoutes(to.lat, to.lng, 'fastest', from.lat, from.lng, { deadline });
      return fallback;
    }
    return { geometry: normalized.geometry, duration: normalized.duration, distance: normalized.distance, durationText: normalized.durationText, distanceText: normalized.distanceText, steps: normalized.steps };
  } catch (error) {
    console.warn('OSRM lỗi, dùng tuyến fallback TP.HCM:', describeError(error));
    const [fallback] = await fallbackRoutes(to.lat, to.lng, 'fastest', from.lat, from.lng, { deadline });
    return fallback;
  }
}

export async function getAlternativeRoutes(toLat = HCM_CENTER.lat, toLng = HCM_CENTER.lng, fromLat = USER_LOCATION.lat, fromLng = USER_LOCATION.lng, preference = 'fastest', options = {}) {
  const deadline = createDeadline();
  const from = normalizePoint(fromLat, fromLng, USER_LOCATION);
  const to = normalizePoint(toLat, toLng, HCM_CENTER);
  const candidateMode = options?.candidateMode === 'cool' ? 'cool' : null;

  try {
    const routes = await fetchOsrmRoute(from.lat, from.lng, to.lat, to.lng, '&alternatives=2', { deadline });
    const normalized = routes.slice(0, 3).map(createOsrmRoute).filter(Boolean);
    if (!normalized.length) throw new Error('OSRM trả về hình học tuyến không dùng được');
    const enriched = await Promise.all(normalized.map((route) => enrichComfort(route, { deadline })));
    if (candidateMode === 'cool') {
      const baseline = createDetourBaseline(enriched);
      const candidates = pickCoolCandidateRoutes(enriched, baseline);
      if (candidates.length >= COOL_CANDIDATE_COUNT) return candidates;
      const fallbackPool = await buildFallbackRoutePool(to.lat, to.lng, from.lat, from.lng, { deadline });
      const boundedFallbackPool = fallbackPool.map((route) => boundFallbackRouteToBaseline(route, baseline));
      const filledCandidates = pickCoolCandidateRoutes([...enriched, ...boundedFallbackPool], baseline);
      if (filledCandidates.length >= COOL_CANDIDATE_COUNT) return filledCandidates;
      return candidates;
    }
    const optimal = pickOptimalRoute(enriched, preference);
    return optimal ? [optimal] : fallbackRoutes(to.lat, to.lng, preference, from.lat, from.lng, { deadline });
  } catch (error) {
    console.warn('OSRM lỗi, dùng tuyến fallback TP.HCM:', describeError(error));
    return fallbackRoutes(to.lat, to.lng, candidateMode === 'cool' ? 'coolest' : preference, from.lat, from.lng, { deadline, candidateMode });
  }
}
