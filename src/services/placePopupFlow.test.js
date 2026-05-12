import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlacePopupSelection, createSearchPlace } from './placePopupFlow.js';

test('place marker selection builds popup state without route mutation payload', () => {
  const place = {
    id: 'tao-dan-park',
    name: 'Công viên Tao Đàn',
    type: 'park',
    district: 'Quận 1',
    lat: 10.7757,
    lng: 106.6925,
    description_vi: 'Mảng xanh lớn ở Quận 1.',
    tags: ['cây xanh', 'đi bộ'],
  };

  const selection = createPlacePopupSelection(place);

  assert.deepEqual(selection, {
    selectedPlace: place,
    flyToLocation: { lat: 10.7757, lng: 106.6925, zoom: 15, id: 'tao-dan-park' },
  });
  assert.equal(Object.hasOwn(selection, 'routes'), false);
  assert.equal(Object.hasOwn(selection, 'route'), false);
  assert.equal(Object.hasOwn(selection, 'preference'), false);
});

test('search result selection creates a description-first place popup destination', () => {
  const searchPlace = createSearchPlace({
    id: 123,
    name: 'Nhà hát Thành phố',
    label: 'Nhà hát Thành phố, Quận 1',
    lat: '10.7766',
    lng: '106.7032',
    raw: { address: { city_district: 'Quận 1', city: 'TP.HCM' } },
  });

  assert.equal(searchPlace.id, 'search-123');
  assert.equal(searchPlace.name, 'Nhà hát Thành phố');
  assert.equal(searchPlace.type, 'search');
  assert.equal(searchPlace.district, 'Quận 1');
  assert.deepEqual(searchPlace.tags, ['tìm kiếm', 'điểm đến']);
  assert.match(searchPlace.description_vi, /Đi tới/);

  const selection = createPlacePopupSelection(searchPlace);
  assert.equal(selection.selectedPlace, searchPlace);
  assert.equal(Object.hasOwn(selection, 'routes'), false);
});

test('invalid destination coordinates are ignored before popup or route handling', () => {
  assert.equal(createPlacePopupSelection({ id: 'bad', lat: 'nope', lng: 106.7 }), null);
  assert.equal(createSearchPlace({ id: 'bad', lat: 10.7, lng: null }), null);
});
