import test from 'node:test';
import assert from 'node:assert/strict';
import { HCM_PLACES, PLACE_CATEGORIES, fallbackPlaces } from './hcmPlaces.js';
import { searchPlaces } from '../services/placesService.js';

const HCM_BOUNDS = {
  minLat: 10.35,
  maxLat: 11.2,
  minLng: 106.35,
  maxLng: 107.15,
};
const REGION_BUCKETS = {
  central: ['Quận 1', 'Quận 3', 'Quận 4', 'Quận 5', 'Quận 10'],
  northAirport: ['Tân Bình', 'Phú Nhuận', 'Gò Vấp'],
  eastRiver: ['Bình Thạnh', 'Thủ Đức'],
  south: ['Quận 7', 'Nhà Bè'],
  westNorthwest: ['Bình Tân', 'Tân Phú', 'Quận 11'],
  outer: ['Hóc Môn', 'Củ Chi'],
};
const BANNED_DEMO_POPUP_COPY = [
  /Điểm đến demo chính/i,
  /kiểm tra tuyến từ metro/i,
  /\bGPS\b/i,
  /điểm xuất phát thủ công/i,
  /\bdemo\b/i,
];

function unique(values) {
  return [...new Set(values)];
}

test('curated HCMC places have stable metadata, valid coordinates, and broad district coverage', () => {
  const categoryIds = new Set(PLACE_CATEGORIES.map((category) => category.id));
  const ids = new Set();
  const districtCounts = new Map();
  const invalidRows = [];

  for (const place of HCM_PLACES) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(place.id)) invalidRows.push(`${place.id}: id must be kebab-case`);
    if (ids.has(place.id)) invalidRows.push(`${place.id}: duplicate id`);
    ids.add(place.id);
    if (!place.name?.trim()) invalidRows.push(`${place.id}: missing name`);
    if (!categoryIds.has(place.type)) invalidRows.push(`${place.id}: undeclared type ${place.type}`);
    if (!place.district?.trim()) invalidRows.push(`${place.id}: missing district`);
    if (!Number.isFinite(place.lat) || place.lat < HCM_BOUNDS.minLat || place.lat > HCM_BOUNDS.maxLat) invalidRows.push(`${place.id}: invalid lat`);
    if (!Number.isFinite(place.lng) || place.lng < HCM_BOUNDS.minLng || place.lng > HCM_BOUNDS.maxLng) invalidRows.push(`${place.id}: invalid lng`);
    if (!place.description_vi?.trim()) invalidRows.push(`${place.id}: missing description_vi`);
    if (!Array.isArray(place.tags) || place.tags.filter((tag) => String(tag).trim().length >= 2).length < 2) invalidRows.push(`${place.id}: tags need at least two meaningful values`);

    districtCounts.set(place.district, (districtCounts.get(place.district) || 0) + 1);
  }

  const districts = [...districtCounts.keys()];
  const maxDistrictShare = Math.max(...districtCounts.values()) / HCM_PLACES.length;
  const coveredRegions = Object.entries(REGION_BUCKETS)
    .filter(([, bucketDistricts]) => bucketDistricts.some((district) => districtCounts.has(district)))
    .map(([region]) => region);

  assert.deepEqual(invalidRows, []);
  assert.equal(ids.size, HCM_PLACES.length);
  assert.ok(districts.length >= 12, `expected at least 12 districts, got ${districts.length}: ${districts.join(', ')}`);
  assert.ok(maxDistrictShare <= 0.25, `largest district share ${(maxDistrictShare * 100).toFixed(1)}% exceeds 25%`);
  assert.deepEqual(coveredRegions.sort(), Object.keys(REGION_BUCKETS).sort());
});

test('fallback places cover every active category and core categories across multiple districts', () => {
  const coreCategories = new Set(['restaurant', 'cafe', 'park', 'greenway']);

  for (const category of PLACE_CATEGORIES) {
    const places = fallbackPlaces(category.id);
    const districts = unique(places.map((place) => place.district));

    assert.ok(places.length >= 2, `${category.id} needs at least two curated fallback places`);
    assert.ok(places.every((place) => place.type === category.id), `${category.id} fallback returned another type`);

    if (coreCategories.has(category.id)) {
      assert.ok(places.length >= 6, `${category.id} needs at least six fallback places`);
      assert.ok(districts.length >= 3, `${category.id} needs at least three districts`);
    }
  }
});

test('Overpass failure still returns curated HCMC fallback places with full metadata', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('blocked overpass for offline validation');
  };

  try {
    const result = await searchPlaces('park', 10.7769, 106.7009, 2600);
    assert.equal(result.source, 'fallback');
    assert.ok(result.places.length >= 6);
    assert.ok(result.places.every((place) => place.id && place.name && place.type === 'park' && place.district && place.description_vi));
    assert.ok(unique(result.places.map((place) => place.district)).length >= 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('required Metro demo points are curated and Bến Thành is not the default demo origin', () => {
  const metro = HCM_PLACES.find((place) => place.id === 'ga-metro-thao-dien');
  const hcmut = HCM_PLACES.find((place) => place.id === 'dh-bach-khoa-ly-thuong-kiet');

  assert.equal(metro?.name, 'Ga Metro Thảo Điền');
  assert.equal(hcmut?.name, 'ĐH Bách Khoa TP.HCM cơ sở Lý Thường Kiệt');
  assert.equal(metro?.important, true);
  assert.equal(hcmut?.important, true);
  assert.notEqual(metro?.name, 'Bến Thành');
});

test('curated Metro and HCMUT descriptions avoid internal demo popup copy', () => {
  const popupPlaces = HCM_PLACES.filter((place) => [
    'ga-metro-thao-dien',
    'dh-bach-khoa-ly-thuong-kiet',
  ].includes(place.id));

  assert.equal(popupPlaces.length, 2);

  for (const place of popupPlaces) {
    const popupDescription = place.description_vi || '';
    for (const bannedCopy of BANNED_DEMO_POPUP_COPY) {
      assert.doesNotMatch(
        popupDescription,
        bannedCopy,
        `${place.name} popup description contains internal copy matching ${bannedCopy}`,
      );
    }
  }
});

test('OSM category mapping is specific for metro, university, parks, restaurants, and unknown text', async () => {
  const { buildOverpassQuery, getOsmCategoryMapping } = await import('../services/placesService.js');
  const mapping = getOsmCategoryMapping();

  assert.match(buildOverpassQuery('transit', 10.8, 106.74, 1200), /railway"="station|public_transport"="station|station"="subway/);
  assert.match(buildOverpassQuery('university', 10.77, 106.66, 1200), /amenity"="university|amenity"="college/);
  assert.match(buildOverpassQuery('park', 10.77, 106.69, 1200), /leisure"="park/);
  assert.match(buildOverpassQuery('restaurant', 10.77, 106.69, 1200), /amenity"="restaurant/);
  assert.doesNotMatch(buildOverpassQuery('university', 10.77, 106.66, 1200), /restaurant/);
  assert.equal(mapping.unknown, 'generic');
});
