import { summarizeRouteContract } from './routeContract.js';

export const MAX_VALIDATION_EVENTS = 50;

const SENSITIVE_KEY_PATTERN = /(authorization|bearer|api[-_]?key|token|password|secret|credential|cookie|set-cookie|x-api-key)/i;
const SENSITIVE_VALUE_PATTERNS = [
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /\b(api[-_]?key|token|password|secret|credential)\s*[:=]\s*['"]?[^'",\s}]+/gi,
];

function isFiniteNumber(value) {
  return Number.isFinite(Number(value));
}

function roundCoordinate(value) {
  if (!isFiniteNumber(value)) return null;
  return Number(Number(value).toFixed(6));
}

function redactString(value) {
  return SENSITIVE_VALUE_PATTERNS.reduce(
    (safeValue, pattern) => safeValue.replace(pattern, '[redacted]'),
    String(value),
  ).slice(0, 280);
}

function sanitizeValue(value, key = '') {
  if (SENSITIVE_KEY_PATTERN.test(key)) return '[redacted]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 60).map((item) => sanitizeValue(item, key));
  if (typeof value !== 'object') return String(value);

  return Object.fromEntries(
    Object.entries(value)
      .filter(([entryKey]) => !SENSITIVE_KEY_PATTERN.test(entryKey))
      .map(([entryKey, entryValue]) => [entryKey, sanitizeValue(entryValue, entryKey)]),
  );
}

export function summarizeCoordinate(coordinate = {}) {
  return {
    lat: roundCoordinate(coordinate.lat),
    lng: roundCoordinate(coordinate.lng),
  };
}

export function summarizePlace(place = null) {
  if (!place) return null;

  return sanitizeValue({
    id: place.id || null,
    name: place.name || null,
    type: place.type || null,
    district: place.district || null,
    lat: roundCoordinate(place.lat),
    lng: roundCoordinate(place.lng),
    tagCount: Array.isArray(place.tags) ? place.tags.length : 0,
    hasDescription: Boolean(place.description_vi),
  });
}

export function summarizeValidationRoute(route = null) {
  if (!route) return null;
  const contract = summarizeRouteContract(route);

  return sanitizeValue({
    ...contract,
    color: route.color || null,
    mode: route.mode || null,
    candidateRank: route.candidateRank ?? null,
    detourRatio: route.detourRatio || null,
    environmentKeys: route.environment ? Object.keys(route.environment).sort() : [],
  });
}

export function sanitizeValidationEvent(event = {}) {
  const summarizeEventRoute = (route) => (
    Array.isArray(route?.missingKeys) && Array.isArray(route?.requiredKeys)
      ? sanitizeValue(route)
      : summarizeValidationRoute(route)
  );

  return sanitizeValue({
    at: event.at || new Date().toISOString(),
    type: event.type || 'validation_event',
    toolName: event.toolName || null,
    category: event.category || null,
    preference: event.preference || null,
    candidateMode: event.candidateMode || null,
    origin: event.origin ? summarizeCoordinate(event.origin) : null,
    destination: event.destination ? summarizeCoordinate(event.destination) : null,
    selectedPlace: event.selectedPlace ? summarizePlace(event.selectedPlace) : null,
    routeCount: Number.isFinite(Number(event.routeCount)) ? Number(event.routeCount) : null,
    candidateCount: Number.isFinite(Number(event.candidateCount)) ? Number(event.candidateCount) : null,
    routes: Array.isArray(event.routes) ? event.routes.slice(0, 2).map(summarizeEventRoute) : undefined,
    ok: event.ok,
    stale: event.stale,
    error: event.error || null,
    note: event.note || null,
  });
}

export function createValidationSnapshot({
  userLocation,
  mapCenter,
  selectedPlace,
  routes = [],
  routeCandidates = [],
  places = [],
  weather = null,
  userMemory = '',
  userPins = [],
  activeOrigin = null,
  activeDestination = null,
  gpsStatus = null,
  placeRegistry = [],
  validationEvents = [],
} = {}) {
  const districtCounts = places.reduce((counts, place) => {
    if (place?.district) counts.set(place.district, (counts.get(place.district) || 0) + 1);
    return counts;
  }, new Map());

  const safeMapCenter = Array.isArray(mapCenter)
    ? mapCenter.slice(0, 2).map(roundCoordinate)
    : null;

  return sanitizeValue({
    app: 'mapmat-hcm-validation',
    userLocation: summarizeCoordinate(userLocation),
    mapCenter: safeMapCenter,
    state: {
      selectedPlacePresent: Boolean(selectedPlace),
      activeOriginSource: activeOrigin?.source || null,
      activeDestinationSource: activeDestination?.source || null,
      gpsStatus,
      activeRouteCount: routes.length,
      routeCandidateCount: routeCandidates.length,
      placeCount: places.length,
      registryCount: Array.isArray(placeRegistry) ? placeRegistry.length : 0,
      districtCount: districtCounts.size,
      memoryPresent: Boolean(String(userMemory || '').trim()),
      pinCount: Array.isArray(userPins) ? userPins.length : 0,
    },
    activeOrigin: summarizePlace(activeOrigin),
    activeDestination: summarizePlace(activeDestination),
    selectedPlace: summarizePlace(selectedPlace),
    places: {
      count: places.length,
      districts: Object.fromEntries([...districtCounts.entries()].sort(([a], [b]) => a.localeCompare(b))),
      districtSamples: places.filter((place) => place?.district).slice(0, 20).map(summarizePlace),
    },
    routes: routes.map(summarizeValidationRoute),
    routeCandidates: routeCandidates.map(summarizeValidationRoute),
    weather: weather
      ? {
          temp: weather.temp ?? null,
          aqi: weather.aqi ?? null,
          uv_index: weather.uv_index ?? null,
          source: weather.source || null,
        }
      : null,
    validationEvents: validationEvents.slice(-MAX_VALIDATION_EVENTS).map(sanitizeValidationEvent),
  });
}
