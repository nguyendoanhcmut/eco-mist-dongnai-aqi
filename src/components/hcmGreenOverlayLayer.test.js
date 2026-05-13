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
    removedLayers: [],
    removedSources: [],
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
    removeLayer(id) {
      this.removedLayers.push(id);
      const index = layers.findIndex((layer) => layer.id === id);
      if (index >= 0) layers.splice(index, 1);
    },
    removeSource(id) {
      this.removedSources.push(id);
      sources.delete(id);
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

test('syncGreenOverlayLayers keeps the static green overlay disabled without adding visible layers', () => {
  const map = createMockMap();
  map.addSource('places', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'place-dots', type: 'circle', source: 'places' });
  map.addLayer({ id: 'selected-place-highlight', type: 'circle', source: 'places' });

  assert.equal(syncGreenOverlayLayers(map).status, 'disabled');
  assert.equal(syncGreenOverlayLayers(map).status, 'disabled');

  const style = map.getStyle();
  const layerIds = style.layers.map((layer) => layer.id);

  assert.equal(map.sourceAddCount, 1);
  assert.equal(map.layerAddCount, 2);
  assert.equal(Boolean(map.getSource(GREEN_OVERLAY_SOURCE_ID)), false);
  assert.equal(Boolean(map.getLayer(GREEN_OVERLAY_FILL_LAYER_ID)), false);
  assert.equal(Boolean(map.getLayer(GREEN_OVERLAY_LINE_LAYER_ID)), false);
  assert.equal(GREEN_OVERLAY_LAYER_IDS.some((id) => layerIds.includes(id)), false);

  const summary = getGreenOverlayLayerSummary(map);
  assert.equal(summary.hasSource, false);
  assert.equal(summary.featureCount, 0);
  assert.equal(summary.layerCount, 0);
  assert.deepEqual(summary.layerIds, []);
  assert.deepEqual(summary.layerTypes, []);
  assert.deepEqual(summary.layerPaints, {});
  assert.equal(summary.disabled, true);
  assert.equal(summary.hasPointFeatures, false);
  assert.equal(summary.overlayBelowInteractiveLayers, true);
});

test('green overlay defers while style reloads and removes stale overlay artifacts', () => {
  const notReadyMap = createMockMap({ ready: false });
  assert.equal(syncGreenOverlayLayers(notReadyMap).status, 'deferred');
  assert.equal(notReadyMap.sourceAddCount, 0);
  assert.equal(notReadyMap.layerAddCount, 0);

  const map = createMockMap();
  map.addSource(GREEN_OVERLAY_SOURCE_ID, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: GREEN_OVERLAY_FILL_LAYER_ID, type: 'fill', source: GREEN_OVERLAY_SOURCE_ID });
  map.addLayer({ id: GREEN_OVERLAY_LINE_LAYER_ID, type: 'line', source: GREEN_OVERLAY_SOURCE_ID });
  syncRouteLayer(map, [{
    id: 'test-route',
    source: 'test',
    label: 'Tuyến kiểm thử',
    geometry: {
      type: 'LineString',
      coordinates: [[106.7009, 10.7769], [106.6931, 10.7905]],
    },
  }]);

  assert.equal(syncGreenOverlayLayers(map).status, 'disabled');

  const styleLayerIds = map.getStyle().layers.map((layer) => layer.id);
  const routeIndex = styleLayerIds.indexOf('route-best');
  assert.equal(routeIndex >= 0, true);
  assert.equal(GREEN_OVERLAY_LAYER_IDS.some((id) => styleLayerIds.includes(id)), false);
  assert.equal(Boolean(map.getSource(GREEN_OVERLAY_SOURCE_ID)), false);
  assert.deepEqual(map.removedLayers, [GREEN_OVERLAY_FILL_LAYER_ID, GREEN_OVERLAY_LINE_LAYER_ID]);
  assert.deepEqual(map.removedSources, [GREEN_OVERLAY_SOURCE_ID]);
  const summary = getGreenOverlayLayerSummary(map);
  assert.equal(summary.layerCount, 0);
  assert.equal(summary.overlayBelowRouteBest, true);
});

test('green overlay remains hidden while park route-best is drawable', () => {
  const map = createMockMap();
  map.addSource(GREEN_OVERLAY_SOURCE_ID, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: GREEN_OVERLAY_FILL_LAYER_ID, type: 'fill', source: GREEN_OVERLAY_SOURCE_ID });
  map.addLayer({ id: GREEN_OVERLAY_LINE_LAYER_ID, type: 'line', source: GREEN_OVERLAY_SOURCE_ID });

  syncRouteLayer(map, [{
    id: 'fastest',
    label: 'Tuyến nhanh nhất',
    source: 'osrm',
    geometry: {
      type: 'LineString',
      coordinates: [
        [106.7009, 10.7769],
        [106.6991, 10.7811],
        [106.6931, 10.7905],
      ],
    },
  }]);

  const result = syncGreenOverlayLayers(map);
  const summary = getGreenOverlayLayerSummary(map);

  assert.equal(result.status, 'disabled');
  assert.equal(Boolean(map.getLayer('route-best')), true);
  assert.equal(summary.disabled, true);
  assert.equal(summary.hasSource, false);
  assert.equal(summary.layerCount, 0);
  assert.deepEqual(summary.layerIds, []);
  assert.deepEqual(summary.layerTypes, []);
  assert.equal(summary.overlayBelowRouteBest, true);
});
