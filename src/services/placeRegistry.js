export const PLACE_SOURCES = Object.freeze({
  curated: 'curated',
  default: 'default',
  gps: 'gps',
  manual: 'manual',
  search: 'search',
  agent: 'agent',
  osm: 'osm',
});

export const IMPORTANT_PLACE_IDS = new Set([
  'ga-metro-thao-dien',
  'dh-bach-khoa-ly-thuong-kiet',
]);

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function createRegistryPlace(place = {}, overrides = {}) {
  const lat = finiteNumber(overrides.lat ?? place.lat);
  const lng = finiteNumber(overrides.lng ?? place.lng);
  if (lat === null || lng === null) return null;

  const source = overrides.source || place.source || PLACE_SOURCES.curated;
  const id = String(overrides.id || place.id || `${source}-${lat.toFixed(5)}-${lng.toFixed(5)}`);

  return {
    id,
    name: overrides.name || place.name || place.label || 'Điểm đã chọn',
    type: overrides.type || place.type || 'place',
    district: overrides.district ?? place.district ?? '',
    lat,
    lng,
    tags: Array.isArray(overrides.tags ?? place.tags) ? [...(overrides.tags ?? place.tags)] : [],
    description_vi: overrides.description_vi || place.description_vi || 'Điểm có thể dùng làm đầu/cuối tuyến.',
    source,
    role: overrides.role ?? place.role ?? null,
    important: Boolean(overrides.important ?? place.important ?? IMPORTANT_PLACE_IDS.has(id)),
    heading: finiteNumber(overrides.heading ?? place.heading),
    accuracy: finiteNumber(overrides.accuracy ?? place.accuracy),
    updatedAt: overrides.updatedAt ?? place.updatedAt ?? null,
  };
}

export function createPlaceRegistry(curatedPlaces = []) {
  return curatedPlaces
    .map((place) => createRegistryPlace(place, { source: PLACE_SOURCES.curated }))
    .filter(Boolean);
}

export function upsertRegistryPlace(registry = [], place = {}) {
  const normalized = createRegistryPlace(place);
  if (!normalized) return registry;
  const withoutExisting = registry.filter((item) => item.id !== normalized.id);
  return [...withoutExisting, normalized];
}

export function createGpsPlace(position = {}, now = Date.now()) {
  const coords = position.coords || position;
  return createRegistryPlace({
    id: 'gps-current-location',
    name: 'Vị trí hiện tại',
    type: 'current-location',
    source: PLACE_SOURCES.gps,
    role: 'origin',
    lat: coords.latitude,
    lng: coords.longitude,
    heading: coords.heading,
    accuracy: coords.accuracy,
    tags: ['gps', 'vị trí hiện tại'],
    description_vi: 'Vị trí GPS mới nhất sau khi bạn bật định vị.',
    updatedAt: now,
  });
}

export function createManualPlace({ lat, lng, role = 'destination', id, name } = {}) {
  const normalizedRole = role === 'origin' ? 'origin' : 'destination';
  return createRegistryPlace({
    id: id || `manual-${normalizedRole}-${Number(lat).toFixed(5)}-${Number(lng).toFixed(5)}`,
    name: name || (normalizedRole === 'origin' ? 'Điểm xuất phát thủ công' : 'Điểm đến thủ công'),
    type: 'manual',
    source: PLACE_SOURCES.manual,
    role: normalizedRole,
    lat,
    lng,
    tags: ['chọn trên bản đồ', normalizedRole],
    description_vi: normalizedRole === 'origin'
      ? 'Điểm xuất phát bạn chọn trực tiếp trên bản đồ.'
      : 'Điểm đến bạn chọn trực tiếp trên bản đồ.',
  });
}

export function createAgentRouteEndpointPlace({ lat, lng, role = 'destination', id, name, source = PLACE_SOURCES.agent } = {}) {
  const normalizedRole = role === 'origin' ? 'origin' : 'destination';
  const prefix = source === PLACE_SOURCES.search || source === PLACE_SOURCES.osm ? source : PLACE_SOURCES.agent;
  const normalizedLat = Number(lat);
  const normalizedLng = Number(lng);
  return createRegistryPlace({
    id: id || `${prefix}-${normalizedRole}-${normalizedLat.toFixed(5)}-${normalizedLng.toFixed(5)}`,
    name: name || (normalizedRole === 'origin' ? 'Điểm xuất phát từ Agent' : 'Điểm đến từ Agent'),
    type: normalizedRole === 'origin' ? 'agent-origin' : 'agent-destination',
    source,
    role: normalizedRole,
    lat,
    lng,
    tags: ['agent', 'tọa độ đã dùng', normalizedRole],
    description_vi: normalizedRole === 'origin'
      ? 'Điểm xuất phát có tọa độ rõ ràng do Agent hoặc công cụ tuyến dùng.'
      : 'Điểm đến có tọa độ rõ ràng do Agent hoặc công cụ tuyến dùng.',
  });
}

function isSamePlace(first, second) {
  if (!first || !second) return false;
  if (first.id && second.id && String(first.id) === String(second.id)) return true;
  return Math.abs(Number(first.lat) - Number(second.lat)) < 0.00001
    && Math.abs(Number(first.lng) - Number(second.lng)) < 0.00001;
}

function shouldRenderPlace(place, activePlaces = []) {
  if (!place) return false;
  if (place.important && (place.source === PLACE_SOURCES.curated || place.source === PLACE_SOURCES.default)) return true;
  if ([PLACE_SOURCES.gps, PLACE_SOURCES.manual, PLACE_SOURCES.search, PLACE_SOURCES.agent].includes(place.source)) return true;
  return activePlaces.some((active) => isSamePlace(place, active));
}

export function getRenderablePlaces(registry = [], { selectedPlace = null, activeOrigin = null, activeDestination = null } = {}) {
  const activePlaces = [selectedPlace, activeOrigin, activeDestination].filter(Boolean);
  const merged = [...registry];

  activePlaces.forEach((place) => {
    if (place && !merged.some((item) => isSamePlace(item, place))) {
      const normalized = createRegistryPlace(place);
      if (normalized) merged.push(normalized);
    }
  });

  return merged.filter((place, index, places) => (
    shouldRenderPlace(place, activePlaces)
    && places.findIndex((item) => item.id === place.id) === index
  ));
}

export function resolveActiveOrigin({ gpsEnabled = false, gpsPlace = null, manualOrigin = null, defaultOrigin = null } = {}) {
  if (gpsEnabled && gpsPlace) return gpsPlace;
  if (manualOrigin) return manualOrigin;
  return defaultOrigin;
}
