import { API_CONFIG } from '../config.js';
import { fallbackPlaces, PLACE_CATEGORIES } from '../data/hcmPlaces.js';

const HCM_CENTER = [106.7009, 10.7769];
const osmTypeByCategory = Object.fromEntries(PLACE_CATEGORIES.map((item) => [item.id, item.osm]));
const CATEGORY_ALIASES = {
  metro: 'transit',
  subway: 'transit',
  station: 'transit',
  transit_station: 'transit',
  transit: 'transit',
  university: 'university',
  college: 'university',
  school: 'university',
  education: 'university',
  park: 'park',
  green: 'park',
  green_space: 'park',
  'green-space': 'park',
  greenspace: 'park',
  restaurant: 'restaurant',
  food: 'restaurant',
  eat: 'restaurant',
};

export function getOsmCategoryMapping() {
  return {
    ...osmTypeByCategory,
    ...CATEGORY_ALIASES,
    university: 'university',
    college: 'university',
    school: 'university',
    park: 'park',
    restaurant: 'restaurant',
    unknown: 'generic',
  };
}

export function normalizePlaceCategory(type = '') {
  const normalized = String(type || '').trim().toLowerCase();
  if (CATEGORY_ALIASES[normalized]) return CATEGORY_ALIASES[normalized];
  if (PLACE_CATEGORIES.some((category) => category.id === normalized)) return normalized;
  return 'generic';
}

function tagSelector(kind, key, value, radius, lat, lng) {
  return `${kind}["${key}"="${value}"](around:${radius},${lat},${lng});`;
}

function namedSelector(kind, radius, lat, lng) {
  return `${kind}["name"](around:${radius},${lat},${lng});`;
}

function buildSelectors(category, lat, lng, radius) {
  if (category === 'park') {
    return [
      tagSelector('node', 'leisure', 'park', radius, lat, lng),
      tagSelector('way', 'leisure', 'park', radius, lat, lng),
      tagSelector('node', 'leisure', 'garden', radius, lat, lng),
      tagSelector('way', 'leisure', 'garden', radius, lat, lng),
      tagSelector('way', 'natural', 'wood', radius, lat, lng),
      tagSelector('way', 'landuse', 'grass', radius, lat, lng),
    ];
  }

  if (category === 'transit') {
    return [
      tagSelector('node', 'railway', 'station', radius, lat, lng),
      tagSelector('way', 'railway', 'station', radius, lat, lng),
      tagSelector('node', 'station', 'subway', radius, lat, lng),
      tagSelector('way', 'station', 'subway', radius, lat, lng),
      tagSelector('node', 'public_transport', 'station', radius, lat, lng),
      tagSelector('way', 'public_transport', 'station', radius, lat, lng),
      tagSelector('node', 'railway', 'subway_entrance', radius, lat, lng),
    ];
  }

  if (category === 'university') {
    return [
      tagSelector('node', 'amenity', 'university', radius, lat, lng),
      tagSelector('way', 'amenity', 'university', radius, lat, lng),
      tagSelector('node', 'amenity', 'college', radius, lat, lng),
      tagSelector('way', 'amenity', 'college', radius, lat, lng),
      tagSelector('node', 'amenity', 'school', radius, lat, lng),
      tagSelector('way', 'amenity', 'school', radius, lat, lng),
    ];
  }

  if (category === 'generic') {
    return [
      namedSelector('node', radius, lat, lng),
      namedSelector('way', radius, lat, lng),
    ];
  }

  const osm = osmTypeByCategory[category];
  if (!osm) {
    return [
      namedSelector('node', radius, lat, lng),
      namedSelector('way', radius, lat, lng),
    ];
  }

  return [
    tagSelector('node', 'amenity', osm, radius, lat, lng),
    tagSelector('way', 'amenity', osm, radius, lat, lng),
  ];
}

export function buildOverpassQuery(type, lat, lng, radius) {
  const category = normalizePlaceCategory(type);
  return `[out:json][timeout:12];(${buildSelectors(category, lat, lng, radius).join('')});out center tags 20;`;
}

function normalizePlace(element, type) {
  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  if (!lat || !lng) return null;
  return {
    id: `osm-${element.type}-${element.id}`,
    name: element.tags?.name || element.tags?.['name:vi'] || 'Chỗ chưa có tên trên OSM',
    type,
    lat,
    lng,
    source: 'osm',
    tags: Object.keys(element.tags || {}).slice(0, 6),
    description_vi: 'Lấy từ OpenStreetMap; nếu tên còn thiếu thì cộng đồng chưa ghi kỹ.'
  };
}

function mergeCategoryResults(category, places = []) {
  if (category === 'generic') return places;

  const mergedPlaces = [...fallbackPlaces(category)];
  places.forEach((place) => {
    if (!mergedPlaces.some((item) => item.id === place.id)) mergedPlaces.push(place);
  });
  return mergedPlaces;
}

export async function searchPlaces(type, lat = HCM_CENTER[1], lng = HCM_CENTER[0], radius = 2500) {
  const category = normalizePlaceCategory(type);
  try {
    const response = await fetch(API_CONFIG.overpass, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: new URLSearchParams({ data: buildOverpassQuery(category, lat, lng, radius) })
    });
    if (!response.ok) throw new Error(`Overpass trả mã ${response.status}`);
    const data = await response.json();
    const places = (data.elements || []).map((element) => normalizePlace(element, category)).filter(Boolean);
    if (!places.length) throw new Error('Overpass không tìm thấy địa điểm gần đây');
    return { places: mergeCategoryResults(category, places), source: 'overpass', error: null };
  } catch (error) {
    return {
      places: category === 'generic' ? [] : fallbackPlaces(category),
      source: 'fallback',
      error: `Overpass đang dở chứng nên dùng dữ liệu TP.HCM có sẵn. Lý do: ${error.message}`
    };
  }
}

export async function searchByKeyword(keyword, lat, lng, radius = 2500) {
  const all = await Promise.all(PLACE_CATEGORIES.map((category) => searchPlaces(category.id, lat, lng, radius)));
  const normalized = keyword.trim().toLowerCase();
  return all.flatMap((result) => result.places).filter((place) => place.name.toLowerCase().includes(normalized));
}
