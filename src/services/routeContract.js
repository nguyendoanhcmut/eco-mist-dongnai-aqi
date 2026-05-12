export const REQUIRED_ROUTE_KEYS = [
  'id',
  'label',
  'color',
  'source',
  'geometry',
  'duration',
  'distance',
  'durationText',
  'distanceText',
  'steps',
  'aqiAverage',
  'environment',
  'greenScore',
  'comfortScore',
  'comfortLabel',
];

export function normalizeRouteText(value = '') {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function normalizeRoutePreference(...values) {
  const normalized = normalizeRouteText(values.flat().filter(Boolean).join(' '));
  const coolestAliases = ['coolest', 'cool', 'comfort', 'comfortable', 'mat', 'thoang', 'green', 'xanh', 'shade', 'shady'];
  if (coolestAliases.some((alias) => normalized.includes(alias))) return 'coolest';
  return 'fastest';
}

export function normalizeRouteToolArgs(args = {}) {
  return {
    ...args,
    preference: normalizeRoutePreference(args.preference, args.priority, args.mode),
  };
}

export function summarizeRouteContract(route = {}) {
  const coordinates = Array.isArray(route.geometry?.coordinates) ? route.geometry.coordinates : [];
  return {
    id: route.id || null,
    label: route.label || null,
    source: route.source || null,
    requiredKeys: REQUIRED_ROUTE_KEYS.filter((key) => Object.hasOwn(route, key)),
    missingKeys: REQUIRED_ROUTE_KEYS.filter((key) => !Object.hasOwn(route, key)),
    geometryType: route.geometry?.type || null,
    coordinateCount: coordinates.length,
    firstCoordinate: coordinates[0] || null,
    lastCoordinate: coordinates.at(-1) || null,
    duration: route.duration,
    distance: route.distance,
    durationText: route.durationText || null,
    distanceText: route.distanceText || null,
    aqiAverage: route.aqiAverage,
    greenScore: route.greenScore,
    comfortScore: route.comfortScore,
    comfortLabel: route.comfortLabel || null,
  };
}
