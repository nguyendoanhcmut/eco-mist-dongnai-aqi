import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGpsPlace,
  createManualPlace,
  createPlaceRegistry,
  getRenderablePlaces,
  resolveActiveOrigin,
  upsertRegistryPlace,
} from './placeRegistry.js';
import { HCM_PLACES } from '../data/hcmPlaces.js';

test('shared place registry stores curated, GPS, manual, search, and Agent-resolved points with source metadata', () => {
  const registry = createPlaceRegistry(HCM_PLACES);
  const gps = createGpsPlace({ coords: { latitude: 10.801, longitude: 106.741, heading: 82 } });
  const manualOrigin = createManualPlace({ lat: 10.79, lng: 106.7, role: 'origin' });
  const manualDestination = createManualPlace({ lat: 10.7724, lng: 106.6578, role: 'destination' });
  const search = {
    id: 'search-hcmut',
    name: 'ĐH Bách Khoa search',
    type: 'search',
    source: 'search',
    lat: 10.7724,
    lng: 106.6578,
  };
  const agent = {
    id: 'agent-hcmut',
    name: 'ĐH Bách Khoa agent',
    type: 'university',
    source: 'agent',
    lat: 10.7724,
    lng: 106.6578,
  };

  const nextRegistry = [gps, manualOrigin, manualDestination, search, agent]
    .reduce((current, place) => upsertRegistryPlace(current, place), registry);

  for (const place of [gps, manualOrigin, manualDestination, search, agent]) {
    const stored = nextRegistry.find((item) => item.id === place.id);
    assert.ok(stored, `${place.id} should be stored`);
    assert.equal(stored.source, place.source);
    assert.ok(Number.isFinite(stored.lat));
    assert.ok(Number.isFinite(stored.lng));
  }
});

test('renderable markers are limited to important curated and active/resolved places, not every OSM result', () => {
  const registry = createPlaceRegistry(HCM_PLACES);
  const osmDump = Array.from({ length: 25 }, (_, index) => ({
    id: `osm-restaurant-${index}`,
    name: `OSM restaurant ${index}`,
    type: 'restaurant',
    source: 'osm',
    lat: 10.77 + index * 0.001,
    lng: 106.7 + index * 0.001,
  }));
  const selectedOsm = { ...osmDump[4], role: 'destination' };
  const nextRegistry = [...osmDump, selectedOsm].reduce((current, place) => upsertRegistryPlace(current, place), registry);

  const markers = getRenderablePlaces(nextRegistry, { selectedPlace: selectedOsm, activeDestination: selectedOsm });
  const names = markers.map((place) => place.name);

  assert.ok(names.includes('Ga Metro Thảo Điền'));
  assert.ok(names.includes('ĐH Bách Khoa TP.HCM cơ sở Lý Thường Kiệt'));
  assert.ok(names.includes(selectedOsm.name));
  assert.equal(markers.filter((place) => place.source === 'osm').length, 1);
  assert.ok(markers.length < HCM_PLACES.length + osmDump.length);
});

test('active origin resolves GPS first, then manual, then selected/default origin after denial or unavailable GPS', () => {
  const defaultOrigin = { id: 'default-origin', name: 'Ga Metro Thảo Điền', source: 'default', lat: 10.8012, lng: 106.7406 };
  const manualOrigin = createManualPlace({ lat: 10.79, lng: 106.7, role: 'origin' });
  const gpsOrigin = createGpsPlace({ coords: { latitude: 10.802, longitude: 106.741 } });

  assert.equal(resolveActiveOrigin({ gpsEnabled: true, gpsPlace: gpsOrigin, manualOrigin, defaultOrigin }).source, 'gps');
  assert.equal(resolveActiveOrigin({ gpsEnabled: true, gpsPlace: null, manualOrigin, defaultOrigin, gpsError: new Error('denied') }).source, 'manual');
  assert.equal(resolveActiveOrigin({ gpsEnabled: false, gpsPlace: gpsOrigin, manualOrigin, defaultOrigin }).source, 'manual');
  assert.equal(resolveActiveOrigin({ gpsEnabled: false, gpsPlace: null, manualOrigin: null, defaultOrigin }).id, 'default-origin');
});
