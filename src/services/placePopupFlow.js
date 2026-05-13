function hasFiniteCoordinate(value) {
  if (value === null || value === undefined || value === '') return false;
  return Number.isFinite(Number(value));
}

export function createPlacePopupSelection(place) {
  if (!place || !hasFiniteCoordinate(place.lat) || !hasFiniteCoordinate(place.lng)) return null;

  return {
    selectedPlace: place,
    flyToLocation: {
      lat: Number(place.lat),
      lng: Number(place.lng),
      zoom: 15,
      id: place.id,
    },
  };
}

function getSearchDistrict(location = {}) {
  const address = location.raw?.address || location.address || {};
  return address.city_district
    || address.suburb
    || address.town
    || address.city
    || address.state
    || 'TP.HCM';
}

export function createSearchPlace(location, idFactory = () => Date.now()) {
  if (!location || !hasFiniteCoordinate(location.lat) || !hasFiniteCoordinate(location.lng)) return null;

  const curatedPlace = location.source === 'curated' || location.raw?.source === 'curated'
    ? (location.raw?.raw || location.raw || location)
    : null;
  if (curatedPlace?.id && curatedPlace?.name) {
    return {
      ...curatedPlace,
      lat: Number(curatedPlace.lat),
      lng: Number(curatedPlace.lng ?? curatedPlace.lon),
      source: 'search',
      role: 'destination',
    };
  }

  const label = location.name || location.label || 'Điểm đã tìm';
  return {
    id: `search-${location.id || idFactory()}`,
    name: label,
    district: getSearchDistrict(location),
    type: 'search',
    lat: Number(location.lat),
    lng: Number(location.lng),
    tags: ['tìm kiếm', 'điểm đến'],
    description_vi: 'Địa điểm được chọn từ thanh tìm kiếm. Mở mô tả trước, chỉ tính tuyến khi bạn bấm Đi tới.',
  };
}

export async function routePlaceFromPopup(place, onRoute, onClose) {
  if (!place || typeof onRoute !== 'function') return [];

  const routes = await onRoute(place);
  const hasRoute = Array.isArray(routes) ? routes.length > 0 : Boolean(routes);
  if (hasRoute) onClose?.();
  return routes;
}
