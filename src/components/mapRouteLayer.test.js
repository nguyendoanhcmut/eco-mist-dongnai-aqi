import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROUTE_LAYER_ID,
  ROUTE_SOURCE_ID,
  getRouteLayerSummary,
  syncRouteLayer,
} from './mapRouteLayer.js';

function line(coordinates) {
  return [{ geometry: { type: 'LineString', coordinates } }];
}

function createMockMap({ ready = true } = {}) {
  const sources = new Map();
  const layers = [];

  return {
    sourceAddCount: 0,
    layerAddCount: 0,
    removedLayers: [],
    removedSources: [],
    movedLayers: [],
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
          this.__mapMatLastData = data;
          this.setDataCount = (this.setDataCount || 0) + 1;
        },
        data: source.data,
        __mapMatLastData: source.data,
        setDataCount: 0,
      };
      sources.set(id, installedSource);
    },
    getLayer(id) {
      return layers.find((layer) => layer.id === id);
    },
    addLayer(layer) {
      assert.equal(Boolean(this.getLayer(layer.id)), false, `duplicate layer add: ${layer.id}`);
      this.layerAddCount += 1;
      layers.push(layer);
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
      this.movedLayers.push(id);
    },
    getStyle() {
      return {
        sources: Object.fromEntries([...sources.entries()]),
        layers: [...layers],
      };
    },
  };
}

test('syncRouteLayer adds route-best once and updates data idempotently for route replacement', () => {
  const map = createMockMap();
  const routeA = line([[106.7009, 10.7769], [106.6925, 10.7757]]);
  const routeB = line([[106.7009, 10.7769], [106.6931, 10.7905]]);

  assert.equal(syncRouteLayer(map, routeA).status, 'rendered');
  assert.equal(syncRouteLayer(map, routeB).status, 'rendered');

  const source = map.getSource(ROUTE_SOURCE_ID);
  assert.equal(map.sourceAddCount, 1);
  assert.equal(map.layerAddCount, 1);
  assert.equal(source.setDataCount, 1);
  assert.equal(Boolean(map.getLayer(ROUTE_LAYER_ID)), true);
  assert.deepEqual(source.__mapMatLastData.geometry.coordinates.at(-1), [106.6931, 10.7905]);

  const summary = getRouteLayerSummary(map);
  assert.equal(summary.hasSource, true);
  assert.equal(summary.hasLayer, true);
  assert.equal(summary.layerCount, 1);
  assert.equal(summary.geometryType, 'LineString');
  assert.equal(summary.coordinateCount, 2);
  assert.deepEqual(summary.lastCoordinate, [106.6931, 10.7905]);
});

test('syncRouteLayer removes route-best for empty routes and defers while style is not ready', () => {
  const map = createMockMap();
  syncRouteLayer(map, line([[106.7009, 10.7769], [106.6925, 10.7757]]));

  assert.equal(syncRouteLayer(map, []).status, 'removed');
  assert.equal(Boolean(map.getLayer(ROUTE_LAYER_ID)), false);
  assert.equal(Boolean(map.getSource(ROUTE_SOURCE_ID)), false);
  assert.deepEqual(map.removedLayers, [ROUTE_LAYER_ID]);
  assert.deepEqual(map.removedSources, [ROUTE_SOURCE_ID]);

  const notReadyMap = createMockMap({ ready: false });
  assert.equal(syncRouteLayer(notReadyMap, line([[106.7009, 10.7769], [106.6925, 10.7757]])).status, 'deferred');
  assert.equal(notReadyMap.sourceAddCount, 0);
  assert.equal(notReadyMap.layerAddCount, 0);
});
