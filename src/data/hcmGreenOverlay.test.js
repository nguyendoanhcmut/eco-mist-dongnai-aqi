import test from 'node:test';
import assert from 'node:assert/strict';
import { HCM_GREEN_OVERLAY, HCM_GREEN_OVERLAY_BOUNDS } from './hcmGreenOverlay.js';

function flattenCoordinates(coordinates) {
  if (!Array.isArray(coordinates)) return [];
  if (coordinates.length >= 2 && coordinates.every((value) => Number.isFinite(Number(value)))) {
    return [[Number(coordinates[0]), Number(coordinates[1])]];
  }
  return coordinates.flatMap(flattenCoordinates);
}

test('static HCMC green overlay covers parks and corridors with valid local GeoJSON', () => {
  assert.equal(HCM_GREEN_OVERLAY.type, 'FeatureCollection');
  assert.equal(Array.isArray(HCM_GREEN_OVERLAY.features), true);
  assert.equal(HCM_GREEN_OVERLAY.features.length >= 16, true);

  const geometryTypes = new Set(HCM_GREEN_OVERLAY.features.map((feature) => feature.geometry?.type));
  assert.equal(geometryTypes.has('Polygon'), true);
  assert.equal(geometryTypes.has('LineString'), true);
  assert.equal(geometryTypes.has('Point'), false);
  assert.equal(geometryTypes.has('MultiPoint'), false);

  const regions = new Set(HCM_GREEN_OVERLAY.features.map((feature) => feature.properties?.region));
  assert.equal(regions.has('central'), true);
  assert.equal(regions.has('east-river'), true);
  assert.equal(regions.has('south'), true);
  assert.equal(regions.has('west-northwest'), true);
  assert.equal(regions.has('outer'), true);

  const kinds = new Set(HCM_GREEN_OVERLAY.features.map((feature) => feature.properties?.kind));
  assert.equal(kinds.has('area'), true);
  assert.equal(kinds.has('corridor'), true);

  HCM_GREEN_OVERLAY.features.forEach((feature) => {
    assert.match(feature.properties.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(Boolean(feature.properties.name), true);
    assert.equal(Boolean(feature.properties.district), true);

    const coordinates = flattenCoordinates(feature.geometry.coordinates);
    assert.equal(coordinates.length >= 2, true, `${feature.properties.id} has enough coordinates`);
    coordinates.forEach(([lng, lat]) => {
      assert.equal(lng >= HCM_GREEN_OVERLAY_BOUNDS.minLng && lng <= HCM_GREEN_OVERLAY_BOUNDS.maxLng, true, `${feature.properties.id} lng in HCMC bounds`);
      assert.equal(lat >= HCM_GREEN_OVERLAY_BOUNDS.minLat && lat <= HCM_GREEN_OVERLAY_BOUNDS.maxLat, true, `${feature.properties.id} lat in HCMC bounds`);
    });

    if (feature.geometry.type === 'Polygon') {
      const ring = feature.geometry.coordinates[0];
      assert.deepEqual(ring[0], ring.at(-1), `${feature.properties.id} polygon ring is closed`);
    }
  });

  assert.equal(JSON.stringify(HCM_GREEN_OVERLAY).toLowerCase().includes('overpass'), false);
});
