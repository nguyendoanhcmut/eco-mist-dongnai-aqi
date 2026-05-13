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

export function forceEstimatedCoolRouteToolArgs(args = {}) {
  return {
    ...normalizeRouteToolArgs(args),
    preference: 'coolest',
  };
}

export function routeDestinationText(value = '') {
  return normalizeRouteText(value)
    .replace(/\b(?:tim|chi|dan)\s+duong\b/g, ' ')
    .replace(/\bduong\s+di\b/g, ' ')
    .replace(/\b(?:directions?|route|routing|navigate|navigation|path)\b/g, ' ')
    .replace(/\b(?:toi|den|tới|đến|ve|về|ra|di|đi|giup|giúp|minh|mình|cho|toi|tôi|please|from|to|nearby|near|around|any)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CATEGORY_ONLY_ROUTE_TARGETS = new Set([
  'cong vien',
  'park',
  'parks',
  'green space',
  'green spaces',
  'greenspace',
  'greenspaces',
  'nha hang',
  'quan an',
  'restaurant',
  'restaurants',
  'food',
  'cafe',
  'ca phe',
  'quan ca phe',
  'dai hoc',
  'truong dai hoc',
  'university',
  'universities',
  'school',
  'schools',
  'metro',
  'ga metro',
  'station',
  'stations',
  'transit',
]);

export function isCategoryOnlyRouteTarget(value = '') {
  const destinationText = routeDestinationText(value)
    .replace(/\b(?:mot|một|a|an|the|nao|nào|bat ky|bất kỳ)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return CATEGORY_ONLY_ROUTE_TARGETS.has(destinationText);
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
