import { HCM_GREEN_OVERLAY } from '../data/hcmGreenOverlay.js';

export const GREEN_OVERLAY_SOURCE_ID = 'hcm-green-overlay';
export const GREEN_OVERLAY_FILL_LAYER_ID = 'hcm-green-overlay-fill';
export const GREEN_OVERLAY_LINE_LAYER_ID = 'hcm-green-overlay-line';
export const GREEN_OVERLAY_LAYER_IDS = [GREEN_OVERLAY_FILL_LAYER_ID, GREEN_OVERLAY_LINE_LAYER_ID];

const INTERACTIVE_ANCHOR_LAYER_IDS = [
  'user-location-pulse',
  'user-location-dot',
  'user-pins',
  'user-pin-labels',
  'station-circles',
  'place-dots',
  'place-labels',
  'selected-place-highlight',
  'route-best',
];

const GREEN_OVERLAY_FILL_LAYER = {
  id: GREEN_OVERLAY_FILL_LAYER_ID,
  type: 'fill',
  source: GREEN_OVERLAY_SOURCE_ID,
  filter: ['==', ['geometry-type'], 'Polygon'],
  paint: {
    'fill-color': '#4ade80',
    'fill-opacity': 0.13,
    'fill-outline-color': 'rgba(134, 239, 172, 0.18)',
  },
};

const GREEN_OVERLAY_LINE_LAYER = {
  id: GREEN_OVERLAY_LINE_LAYER_ID,
  type: 'line',
  source: GREEN_OVERLAY_SOURCE_ID,
  filter: ['==', ['geometry-type'], 'LineString'],
  layout: {
    'line-cap': 'round',
    'line-join': 'round',
  },
  paint: {
    'line-color': '#86efac',
    'line-width': [
      'interpolate',
      ['linear'],
      ['zoom'],
      10,
      2.2,
      14,
      5.2,
    ],
    'line-opacity': 0.3,
    'line-blur': 0.6,
  },
};

function mapStyleIsReady(map) {
  if (!map) return false;
  if (typeof map.isStyleLoaded === 'function') return Boolean(map.isStyleLoaded());
  if (typeof map.loaded === 'function') return Boolean(map.loaded());
  return true;
}

function rememberGreenOverlayData(source) {
  if (!source) return;
  source.__mapMatGreenOverlayData = HCM_GREEN_OVERLAY;
  if ('data' in source) source.data = HCM_GREEN_OVERLAY;
}

function findInteractiveAnchorLayerId(map) {
  const layers = map.getStyle?.().layers || [];
  return layers.find((layer) => INTERACTIVE_ANCHOR_LAYER_IDS.includes(layer.id))?.id;
}

function addOverlayLayer(map, layer) {
  const anchorLayerId = findInteractiveAnchorLayerId(map);
  if (anchorLayerId) {
    map.addLayer(layer, anchorLayerId);
    return;
  }
  map.addLayer(layer);
}

export function syncGreenOverlayLayers(map) {
  if (!mapStyleIsReady(map)) return { status: 'deferred' };

  const existingSource = map.getSource?.(GREEN_OVERLAY_SOURCE_ID);
  if (existingSource) {
    existingSource.setData?.(HCM_GREEN_OVERLAY);
    rememberGreenOverlayData(existingSource);
  } else {
    map.addSource(GREEN_OVERLAY_SOURCE_ID, { type: 'geojson', data: HCM_GREEN_OVERLAY });
    rememberGreenOverlayData(map.getSource?.(GREEN_OVERLAY_SOURCE_ID));
  }

  if (!map.getLayer?.(GREEN_OVERLAY_FILL_LAYER_ID)) addOverlayLayer(map, GREEN_OVERLAY_FILL_LAYER);
  if (!map.getLayer?.(GREEN_OVERLAY_LINE_LAYER_ID)) addOverlayLayer(map, GREEN_OVERLAY_LINE_LAYER);

  return {
    status: 'rendered',
    summary: getGreenOverlayLayerSummary(map),
  };
}

export function getGreenOverlayLayerSummary(map) {
  if (!map) {
    return {
      hasSource: false,
      featureCount: 0,
      layerCount: 0,
      layerIds: [],
      layerTypes: [],
      layerPaints: {},
      geometryTypes: [],
      hasPointFeatures: false,
      overlayBelowInteractiveLayers: true,
      overlayBelowRouteBest: true,
    };
  }

  const source = map.getSource?.(GREEN_OVERLAY_SOURCE_ID) || null;
  const styleLayers = map.getStyle?.().layers || [];
  const styleLayerIds = styleLayers.map((layer) => layer.id);
  const overlayLayers = styleLayers.filter((layer) => GREEN_OVERLAY_LAYER_IDS.includes(layer.id));
  const overlayIndexes = overlayLayers.map((layer) => styleLayerIds.indexOf(layer.id));
  const maxOverlayIndex = overlayIndexes.length ? Math.max(...overlayIndexes) : -1;
  const sourceData = source?.__mapMatGreenOverlayData || source?._data || source?.data || HCM_GREEN_OVERLAY;
  const features = Array.isArray(sourceData?.features) ? sourceData.features : [];
  const geometryTypes = [...new Set(features.map((feature) => feature.geometry?.type).filter(Boolean))];
  const interactiveLayerIndexes = INTERACTIVE_ANCHOR_LAYER_IDS
    .map((id) => styleLayerIds.indexOf(id))
    .filter((index) => index >= 0);
  const routeBestIndex = styleLayerIds.indexOf('route-best');

  return {
    hasSource: Boolean(source),
    featureCount: features.length,
    layerCount: overlayLayers.length,
    layerIds: overlayLayers.map((layer) => layer.id),
    layerTypes: overlayLayers.map((layer) => layer.type),
    layerPaints: Object.fromEntries(overlayLayers.map((layer) => [layer.id, layer.paint || {}])),
    geometryTypes,
    hasPointFeatures: geometryTypes.some((type) => type === 'Point' || type === 'MultiPoint'),
    overlayBelowInteractiveLayers: maxOverlayIndex < 0 || interactiveLayerIndexes.every((index) => index > maxOverlayIndex),
    overlayBelowRouteBest: routeBestIndex < 0 || maxOverlayIndex < routeBestIndex,
  };
}
