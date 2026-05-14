import test from 'node:test';
import assert from 'node:assert/strict';
import { HCM_PLACES } from '../data/hcmPlaces.js';
import { createPlacePopupSelection, createSearchPlace, routePlaceFromPopup } from './placePopupFlow.js';

const BANNED_CURATED_POPUP_COPY = [
  /Điểm đến demo chính/i,
  /kiểm tra tuyến từ metro/i,
  /\bGPS\b/i,
  /điểm xuất phát thủ công/i,
  /\bdemo\b/i,
];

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

test('curated alias search selection preserves exact HCMUT endpoint before popup routing', () => {
  const searchPlace = createSearchPlace({
    id: 'dh-bach-khoa-ly-thuong-kiet',
    name: 'ĐH Bách Khoa TP.HCM cơ sở Lý Thường Kiệt',
    lat: 10.7724,
    lng: 106.6578,
    source: 'curated',
    raw: {
      id: 'dh-bach-khoa-ly-thuong-kiet',
      name: 'ĐH Bách Khoa TP.HCM cơ sở Lý Thường Kiệt',
      type: 'university',
      district: 'Quận 10',
      lat: 10.7724,
      lng: 106.6578,
      source: 'curated',
      tags: ['đại học', 'hcmut', 'lý thường kiệt'],
      description_vi: 'Cơ sở Lý Thường Kiệt của ĐH Bách Khoa TP.HCM ở Quận 10.',
    },
  });

  assert.equal(searchPlace.id, 'dh-bach-khoa-ly-thuong-kiet');
  assert.equal(searchPlace.name, 'ĐH Bách Khoa TP.HCM cơ sở Lý Thường Kiệt');
  assert.equal(searchPlace.type, 'university');
  assert.equal(searchPlace.source, 'search');
  assert.equal(searchPlace.role, 'destination');
  assert.equal(searchPlace.lat, 10.7724);
  assert.equal(searchPlace.lng, 106.6578);
  assert.doesNotMatch(searchPlace.name, /Cục Gạch|Khoa học Tự nhiên/i);
});

test('curated Metro and HCMUT popup selections expose public copy and route action data', async () => {
  const popupPlaces = HCM_PLACES.filter((place) => [
    'ga-metro-thao-dien',
    'dh-bach-khoa-ly-thuong-kiet',
  ].includes(place.id));

  assert.equal(popupPlaces.length, 2);

  for (const place of popupPlaces) {
    const selection = createPlacePopupSelection(place);
    assert.equal(selection.selectedPlace, place);
    assert.equal(Object.hasOwn(selection, 'routes'), false);
    assert.ok(place.name);
    assert.ok(place.description_vi);

    const popupText = [
      place.name,
      place.district,
      place.type,
      place.description_vi,
      ...(Array.isArray(place.tags) ? place.tags : []),
    ].filter(Boolean).join(' ');

    for (const bannedCopy of BANNED_CURATED_POPUP_COPY) {
      assert.doesNotMatch(
        popupText,
        bannedCopy,
        `${place.name} popup content contains internal copy matching ${bannedCopy}`,
      );
    }

    let routedPlace;
    const routes = await routePlaceFromPopup(
      place,
      async (target) => {
        routedPlace = target;
        return [{ id: `route-to-${target.id}` }];
      },
      () => {},
    );

    assert.equal(routedPlace, place);
    assert.deepEqual(routes, [{ id: `route-to-${place.id}` }]);
  }
});

test('invalid destination coordinates are ignored before popup or route handling', () => {
  assert.equal(createPlacePopupSelection({ id: 'bad', lat: 'nope', lng: 106.7 }), null);
  assert.equal(createSearchPlace({ id: 'bad', lat: 10.7, lng: null }), null);
});

test('popup route action closes popup only after route callback returns a route', async () => {
  const place = {
    id: 'quan-bui-original',
    name: 'Quán Bụi Original',
    lat: 10.7839,
    lng: 106.6907,
  };
  let closeCount = 0;

  const emptyRoutes = await routePlaceFromPopup(
    place,
    async (target) => {
      assert.equal(target, place);
      return [];
    },
    () => {
      closeCount += 1;
    },
  );

  assert.deepEqual(emptyRoutes, []);
  assert.equal(closeCount, 0);

  const routes = await routePlaceFromPopup(
    place,
    async (target) => {
      assert.equal(target, place);
      return [{ id: 'route-to-quan-bui' }];
    },
    () => {
      closeCount += 1;
    },
  );

  assert.deepEqual(routes, [{ id: 'route-to-quan-bui' }]);
  assert.equal(closeCount, 1);
});
