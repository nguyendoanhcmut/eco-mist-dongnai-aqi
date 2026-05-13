export const ROUTE_SOURCE_ID = 'route-best';
export const ROUTE_LAYER_ID = 'route-best';

const ROUTE_PAINT = {
  'line-color': '#34d399',
  'line-width': 6.5,
  'line-opacity': 0.96,
  'line-blur': 0.08,
};

const ROUTE_LAYOUT = {
  'line-cap': 'round',
  'line-join': 'round',
};

function isFiniteLngLat(coordinate) {
  return Array.isArray(coordinate)
    && coordinate.length >= 2
    && Number.isFinite(Number(coordinate[0]))
    && Number.isFinite(Number(coordinate[1]));
}

function normalizeRouteData(routes = []) {
  const route = routes?.[0];
  const geometry = route?.geometry;
  if (geometry?.type !== 'LineString') return null;

  const coordinates = Array.isArray(geometry.coordinates)
    ? geometry.coordinates.map((coordinate) => [Number(coordinate[0]), Number(coordinate[1])])
    : [];

  if (coordinates.length < 2 || !coordinates.every(isFiniteLngLat)) return null;

  return {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates },
    properties: {
      id: route.id || ROUTE_LAYER_ID,
      source: route.source || 'unknown',
      label: route.label || 'Tuyến đã chọn',
    },
  };
}

function mapStyleIsReady(map) {
  if (!map) return false;
  if (typeof map.isStyleLoaded === 'function' && map.isStyleLoaded()) return true;
  const style = typeof map.getStyle === 'function' ? map.getStyle() : null;
  if (style?.version === 8 && Array.isArray(style.layers)) return true;
  if (typeof map.loaded === 'function') return Boolean(map.loaded());
  return true;
}

function getRouteSourceData(source) {
  return source?.__mapMatLastData || source?._data || source?.data || null;
}

function rememberRouteSourceData(source, routeData) {
  if (!source) return;
  source.__mapMatLastData = routeData;
  if ('data' in source) source.data = routeData;
}

function removeRouteLayer(map) {
  if (map.getLayer?.(ROUTE_LAYER_ID)) map.removeLayer(ROUTE_LAYER_ID);
  if (map.getSource?.(ROUTE_SOURCE_ID)) map.removeSource(ROUTE_SOURCE_ID);
}

function ensureRouteLayerOnTop(map) {
  if (typeof map.moveLayer === 'function' && map.getLayer?.(ROUTE_LAYER_ID)) {
    try {
      map.moveLayer(ROUTE_LAYER_ID);
    } catch {
      // Some MapLibre styles can briefly reject moveLayer during reload. The
      // next route/style sync will retry, and rendering remains valid.
    }
  }
}

export function syncRouteLayer(map, routes = []) {
  if (!mapStyleIsReady(map)) return { status: 'deferred' };

  const routeData = normalizeRouteData(routes);
  if (!routeData) {
    removeRouteLayer(map);
    return { status: 'removed' };
  }

  const existingSource = map.getSource?.(ROUTE_SOURCE_ID);
  if (existingSource) {
    existingSource.setData(routeData);
    rememberRouteSourceData(existingSource, routeData);
  } else {
    map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: routeData });
  }

  if (!map.getLayer?.(ROUTE_LAYER_ID)) {
    map.addLayer({
      id: ROUTE_LAYER_ID,
      type: 'line',
      source: ROUTE_SOURCE_ID,
      layout: ROUTE_LAYOUT,
      paint: ROUTE_PAINT,
    });
  }

  rememberRouteSourceData(map.getSource?.(ROUTE_SOURCE_ID), routeData);
  ensureRouteLayerOnTop(map);
  return { status: 'rendered', routeData };
}

export function getRouteLayerSummary(map) {
  if (!map) {
    return {
      hasSource: false,
      hasLayer: false,
      layerCount: 0,
      geometryType: null,
      coordinateCount: 0,
      firstCoordinate: null,
      lastCoordinate: null,
    };
  }

  const source = map.getSource?.(ROUTE_SOURCE_ID) || null;
  const layer = map.getLayer?.(ROUTE_LAYER_ID) || null;
  const style = map.getStyle?.() || {};
  const styleLayers = Array.isArray(style.layers) ? style.layers : [];
  const sourceData = getRouteSourceData(source);
  const coordinates = sourceData?.geometry?.type === 'LineString' && Array.isArray(sourceData.geometry.coordinates)
    ? sourceData.geometry.coordinates
    : [];

  return {
    hasSource: Boolean(source),
    hasLayer: Boolean(layer),
    layerCount: styleLayers.filter((styleLayer) => styleLayer.id === ROUTE_LAYER_ID).length,
    geometryType: sourceData?.geometry?.type || null,
    coordinateCount: coordinates.length,
    firstCoordinate: coordinates[0] || null,
    lastCoordinate: coordinates.at(-1) || null,
    source: sourceData?.properties?.source || null,
    label: sourceData?.properties?.label || null,
  };
}
