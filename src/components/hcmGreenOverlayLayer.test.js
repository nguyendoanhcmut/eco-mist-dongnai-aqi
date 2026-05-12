import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GREEN_OVERLAY_FILL_LAYER_ID,
  GREEN_OVERLAY_LAYER_IDS,
  GREEN_OVERLAY_LINE_LAYER_ID,
  GREEN_OVERLAY_SOURCE_ID,
  getGreenOverlayLayerSummary,
  syncGreenOverlayLayers,
} from './hcmGreenOverlayLayer.js';
import { syncRouteLayer } from './mapRouteLayer.js';

function createMockMap({ ready = true } = {}) {
  const sources = new Map();
  const layers = [];

  return {
    sourceAddCount: 0,
    layerAddCount: 0,
    loaded() {
      return ready;
    },
    isStyleLoaded() {
      return ready;
    },
    getSource(id) {
      return sources.get(id);
    },
    addSource(id, source) {
      assert.equal(sources.has(id), false, `duplicate source add: ${id}`);
      this.sourceAddCount += 1;
      const installedSource = {
        ...source,
        setData(data) {
          this.data = data;
          this.__mapMatGreenOverlayData = data;
          this.setDataCount = (this.setDataCount || 0) + 1;
        },
        data: source.data,
        __mapMatGreenOverlayData: source.data,
        setDataCount: 0,
      };
      sources.set(id, installedSource);
    },
    getLayer(id) {
      return layers.find((layer) => layer.id === id);
    },
    addLayer(layer, beforeId) {
      assert.equal(Boolean(this.getLayer(layer.id)), false, `duplicate layer add: ${layer.id}`);
      this.layerAddCount += 1;
      const nextLayer = { ...layer };
      const index = beforeId ? layers.findIndex((existingLayer) => existingLayer.id === beforeId) : -1;
      if (index >= 0) layers.splice(index, 0, nextLayer);
      else layers.push(nextLayer);
    },
    moveLayer(id) {
      const index = layers.findIndex((layer) => layer.id === id);
      if (index < 0) return;
      const [layer] = layers.splice(index, 1);
      layers.push(layer);
    },
    getStyle() {
      return {
        sources: Object.fromEntries([...sources.entries()]),
        layers: [...layers],
      };
    },
  };
}

test('syncGreenOverlayLayers adds subtle fill and line layers idempotently below interactive map layers', () => {
  const map = createMockMap();
  map.addSource('places', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'place-dots', type: 'circle', source: 'places' });
  map.addLayer({ id: 'selected-place-highlight', type: 'circle', source: 'places' });

  assert.equal(syncGreenOverlayLayers(map).status, 'rendered');
  assert.equal(syncGreenOverlayLayers(map).status, 'rendered');

  const style = map.getStyle();
  const layerIds = style.layers.map((layer) => layer.id);
  const fillLayer = map.getLayer(GREEN_OVERLAY_FILL_LAYER_ID);
  const lineLayer = map.getLayer(GREEN_OVERLAY_LINE_LAYER_ID);

  assert.equal(map.sourceAddCount, 2);
  assert.equal(map.layerAddCount, 4);
  assert.equal(Boolean(map.getSource(GREEN_OVERLAY_SOURCE_ID)), true);
  assert.equal(fillLayer.type, 'fill');
  assert.equal(lineLayer.type, 'line');
  assert.equal(fillLayer.paint['fill-opacity'] <= 0.16, true);
  assert.equal(lineLayer.paint['line-opacity'] <= 0.35, true);
  assert.equal(layerIds.indexOf(GREEN_OVERLAY_LINE_LAYER_ID) < layerIds.indexOf('place-dots'), true);
  assert.equal(layerIds.indexOf(GREEN_OVERLAY_LINE_LAYER_ID) < layerIds.indexOf('selected-place-highlight'), true);

  const summary = getGreenOverlayLayerSummary(map);
  assert.equal(summary.hasSource, true);
  assert.equal(summary.featureCount > 0, true);
  assert.equal(summary.layerCount, 2);
  assert.deepEqual(summary.layerIds, GREEN_OVERLAY_LAYER_IDS);
  assert.deepEqual(summary.layerTypes, ['fill', 'line']);
  assert.equal(summary.layerPaints[GREEN_OVERLAY_FILL_LAYER_ID]['fill-opacity'] <= 0.16, true);
  assert.equal(summary.layerPaints[GREEN_OVERLAY_LINE_LAYER_ID]['line-opacity'] <= 0.35, true);
  assert.equal(summary.layerTypes.some((type) => type === 'circle' || type === 'symbol'), false);
  assert.equal(summary.hasPointFeatures, false);
  assert.equal(summary.overlayBelowInteractiveLayers, true);
});

test('green overlay defers while style reloads and route-best remains above it', () => {
  const notReadyMap = createMockMap({ ready: false });
  assert.equal(syncGreenOverlayLayers(notReadyMap).status, 'deferred');
  assert.equal(notReadyMap.sourceAddCount, 0);
  assert.equal(notReadyMap.layerAddCount, 0);

  const map = createMockMap();
  assert.equal(syncGreenOverlayLayers(map).status, 'rendered');
  syncRouteLayer(map, [{
    id: 'test-route',
    source: 'test',
    label: 'Tuyến kiểm thử',
    geometry: {
      type: 'LineString',
      coordinates: [[106.7009, 10.7769], [106.6931, 10.7905]],
    },
  }]);

  const styleLayerIds = map.getStyle().layers.map((layer) => layer.id);
  const routeIndex = styleLayerIds.indexOf('route-best');
  const overlayIndexes = GREEN_OVERLAY_LAYER_IDS.map((id) => styleLayerIds.indexOf(id));
  assert.equal(overlayIndexes.every((index) => index >= 0 && index < routeIndex), true);
  assert.equal(getGreenOverlayLayerSummary(map).overlayBelowRouteBest, true);
});
