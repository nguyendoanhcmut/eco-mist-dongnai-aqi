import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOverpassQuery,
  normalizePlaceCategory,
  searchByKeyword,
  searchPlaces,
} from './placesService.js';
import {
  findCuratedAliasMatches,
  resolveCuratedAlias,
  resolveCuratedRouteAliases,
} from './curatedPlaceResolver.js';

function hasRestaurantFilter(query) {
  return /amenity"="restaurant/.test(query);
}

test('OSM category resolver uses specific tags for transit, education, parks, food, and unknown intents', () => {
  const metroQuery = buildOverpassQuery('metro', 10.8012, 106.7406, 1200);
  const transitStationQuery = buildOverpassQuery('transit_station', 10.8012, 106.7406, 1200);
  const universityQuery = buildOverpassQuery('university', 10.7724, 106.6578, 1200);
  const schoolQuery = buildOverpassQuery('school', 10.7724, 106.6578, 1200);
  const parkQuery = buildOverpassQuery('park', 10.7757, 106.6925, 1200);
  const restaurantQuery = buildOverpassQuery('restaurant', 10.775, 106.7, 1200);
  const unknownQuery = buildOverpassQuery('somewhere interesting', 10.775, 106.7, 1200);

  assert.equal(normalizePlaceCategory('metro'), 'transit');
  assert.equal(normalizePlaceCategory('transit_station'), 'transit');
  assert.match(metroQuery, /railway"="station|station"="subway|public_transport"="station/);
  assert.match(transitStationQuery, /railway"="station|station"="subway|public_transport"="station/);
  assert.equal(hasRestaurantFilter(metroQuery), false);
  assert.equal(hasRestaurantFilter(transitStationQuery), false);

  assert.equal(normalizePlaceCategory('school'), 'university');
  assert.match(universityQuery, /amenity"="university/);
  assert.match(universityQuery, /amenity"="college/);
  assert.match(schoolQuery, /amenity"="school/);
  assert.equal(hasRestaurantFilter(universityQuery), false);
  assert.equal(hasRestaurantFilter(schoolQuery), false);

  assert.match(parkQuery, /leisure"="park/);
  assert.equal(hasRestaurantFilter(parkQuery), false);
  assert.match(restaurantQuery, /amenity"="restaurant/);
  assert.match(unknownQuery, /node\["name"\]/);
  assert.equal(hasRestaurantFilter(unknownQuery), false);
});

test('plural and free-form category aliases map to specific OSM filters', () => {
  const parksQuery = buildOverpassQuery('nearby parks', 10.7757, 106.6925, 1200);
  const restaurantsQuery = buildOverpassQuery('quiet restaurants', 10.775, 106.7, 1200);
  const schoolsQuery = buildOverpassQuery('schools around here', 10.7724, 106.6578, 1200);
  const universitiesQuery = buildOverpassQuery('universities near me', 10.7724, 106.6578, 1200);

  assert.equal(normalizePlaceCategory('parks'), 'park');
  assert.equal(normalizePlaceCategory('restaurants'), 'restaurant');
  assert.equal(normalizePlaceCategory('schools'), 'university');
  assert.equal(normalizePlaceCategory('universities'), 'university');
  assert.match(parksQuery, /leisure"="park/);
  assert.match(restaurantsQuery, /amenity"="restaurant/);
  assert.match(schoolsQuery, /amenity"="school/);
  assert.match(universitiesQuery, /amenity"="university/);
  assert.equal(hasRestaurantFilter(parksQuery), false);
  assert.equal(hasRestaurantFilter(schoolsQuery), false);
  assert.equal(hasRestaurantFilter(universitiesQuery), false);
});

test('keyword place lookup searches by name instead of degrading to restaurant defaults', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('blocked for deterministic keyword fallback');
  };

  try {
    const results = await searchByKeyword('Bach Khoa', 10.8012, 106.7406, 2600);
    assert.ok(results.some((place) => place.id === 'dh-bach-khoa-ly-thuong-kiet'));
    assert.equal(results.some((place) => place.type === 'restaurant'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('category fallback search keeps curated metro, HCMUT, park, and food entries category-appropriate', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('blocked for deterministic category fallback');
  };

  try {
    const metro = await searchPlaces('transit_station', 10.8012, 106.7406, 1200);
    assert.equal(metro.source, 'fallback');
    assert.ok(metro.places.some((place) => place.id === 'ga-metro-thao-dien' && place.type === 'transit'));
    assert.equal(metro.places.some((place) => place.type === 'restaurant'), false);

    const university = await searchPlaces('school', 10.7724, 106.6578, 1200);
    assert.equal(university.source, 'fallback');
    assert.ok(university.places.some((place) => place.id === 'dh-bach-khoa-ly-thuong-kiet' && place.type === 'university'));
    assert.equal(university.places.some((place) => place.type === 'restaurant'), false);

    const park = await searchPlaces('green_space', 10.7757, 106.6925, 1200);
    assert.equal(park.source, 'fallback');
    assert.ok(park.places.length > 0);
    assert.ok(park.places.every((place) => place.type === 'park'));

    const restaurant = await searchPlaces('restaurant', 10.775, 106.7, 1200);
    assert.equal(restaurant.source, 'fallback');
    assert.ok(restaurant.places.length > 0);
    assert.ok(restaurant.places.every((place) => place.type === 'restaurant'));

    const unknown = await searchPlaces('surprise me', 10.775, 106.7, 1200);
    assert.equal(unknown.source, 'fallback');
    assert.deepEqual(unknown.places, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('live OSM category results are augmented with matching curated metro and HCMUT entries only', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (_url, options = {}) => {
    calls.push(String(options.body || ''));
    return {
      ok: true,
      async json() {
        return {
          elements: [{
            type: 'node',
            id: calls.length,
            lat: calls.length === 1 ? 10.802 : 10.773,
            lon: calls.length === 1 ? 106.741 : 106.658,
            tags: { name: calls.length === 1 ? 'OSM Metro Station' : 'OSM School', amenity: calls.length === 1 ? undefined : 'school' },
          }],
        };
      },
    };
  };

  try {
    const metro = await searchPlaces('metro', 10.8012, 106.7406, 1200);
    assert.equal(metro.source, 'overpass');
    assert.ok(decodeURIComponent(calls[0]).includes('railway"="station'));
    assert.ok(metro.places.some((place) => place.id === 'osm-node-1' && place.type === 'transit' && place.source === 'osm'));
    assert.ok(metro.places.some((place) => place.id === 'ga-metro-thao-dien' && place.type === 'transit'));
    assert.equal(metro.places.some((place) => place.type === 'restaurant'), false);

    const university = await searchPlaces('school', 10.7724, 106.6578, 1200);
    assert.equal(university.source, 'overpass');
    assert.ok(decodeURIComponent(calls[1]).includes('amenity"="school'));
    assert.ok(university.places.some((place) => place.id === 'osm-node-2' && place.type === 'university' && place.source === 'osm'));
    assert.ok(university.places.some((place) => place.id === 'dh-bach-khoa-ly-thuong-kiet' && place.type === 'university'));
    assert.equal(university.places.some((place) => place.type === 'restaurant'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('curated aliases resolve Metro Thảo Điền and HCMUT before any broad OSM fallback', () => {
  const metro = resolveCuratedAlias('Thao Dien Metro');
  const hcmutFromVietnamese = resolveCuratedAlias('Đại học Bách Khoa');
  const hcmutFromAbbreviation = resolveCuratedAlias('ĐH Bách Khoa');
  const hcmutFromEnglish = resolveCuratedAlias('HCMUT');

  assert.equal(metro?.id, 'ga-metro-thao-dien');
  assert.equal(hcmutFromVietnamese?.id, 'dh-bach-khoa-ly-thuong-kiet');
  assert.equal(hcmutFromAbbreviation?.id, 'dh-bach-khoa-ly-thuong-kiet');
  assert.equal(hcmutFromEnglish?.id, 'dh-bach-khoa-ly-thuong-kiet');

  const wrongPlaceNames = [
    hcmutFromVietnamese?.name,
    hcmutFromAbbreviation?.name,
    hcmutFromEnglish?.name,
  ].join('\n');
  assert.doesNotMatch(wrongPlaceNames, /Cục Gạch|Khoa học Tự nhiên|restaurant|quán/i);
});

test('route aliases select exact curated endpoints for Metro Thảo Điền to Bách Khoa prompts', () => {
  const cases = [
    'từ Metro Thảo Điền tới Đại học Bách Khoa',
    'directions from Thao Dien Metro to HCMUT',
    'chỉ đường từ ga metro Thảo Điền đến ĐH Bách Khoa',
  ];

  for (const prompt of cases) {
    const routeAliases = resolveCuratedRouteAliases(prompt);
    assert.equal(routeAliases.origin?.id, 'ga-metro-thao-dien', prompt);
    assert.equal(routeAliases.destination?.id, 'dh-bach-khoa-ly-thuong-kiet', prompt);
    assert.equal(routeAliases.usedCuratedFastPath, true, prompt);
  }
});

test('curated alias search returns HCMUT without contacting OSM or choosing wrong universities/restaurants', () => {
  const matches = findCuratedAliasMatches('ĐH Bách Khoa');

  assert.equal(matches[0]?.id, 'dh-bach-khoa-ly-thuong-kiet');
  assert.equal(matches.some((place) => place.id === 'cuc-gach-quan'), false);
  assert.equal(matches.some((place) => place.id === 'dh-khoa-hoc-tu-nhien-nguyen-van-cu'), false);
  assert.equal(matches.some((place) => place.type === 'restaurant'), false);
});
