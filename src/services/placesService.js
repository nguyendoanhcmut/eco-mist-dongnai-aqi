import { API_CONFIG } from '../config.js';
import { fallbackPlaces, PLACE_CATEGORIES } from '../data/hcmPlaces.js';

const HCM_CENTER = [106.7009, 10.7769];
const osmTypeByCategory = Object.fromEntries(PLACE_CATEGORIES.map((item) => [item.id, item.osm]));

export function getOsmCategoryMapping() {
  return {
    ...osmTypeByCategory,
    transit: 'transit_station',
    metro: 'transit_station',
    subway: 'transit_station',
    university: 'university',
    college: 'university',
    school: 'university',
    park: 'park',
    restaurant: 'restaurant',
    unknown: 'generic',
  };
}

function normalizeCategory(type = '') {
  const normalized = String(type || '').trim().toLowerCase();
  if (['metro', 'subway', 'station', 'transit_station', 'transit'].includes(normalized)) return 'transit';
  if (['university', 'college', 'school', 'education'].includes(normalized)) return 'university';
  if (['park', 'green', 'green_space', 'green-space'].includes(normalized)) return 'park';
  if (PLACE_CATEGORIES.some((category) => category.id === normalized)) return normalized;
  return 'generic';
}

export function buildOverpassQuery(type, lat, lng, radius) {
  const category = normalizeCategory(type);
  const osm = osmTypeByCategory[category] || 'restaurant';
  if (category === 'park') {
    return `[out:json][timeout:12];(node["leisure"="park"](around:${radius},${lat},${lng});way["leisure"="park"](around:${radius},${lat},${lng});node["amenity"="park"](around:${radius},${lat},${lng}););out center tags 20;`;
  }
  if (category === 'transit') {
    return `[out:json][timeout:12];(node["railway"="station"](around:${radius},${lat},${lng});way["railway"="station"](around:${radius},${lat},${lng});node["station"="subway"](around:${radius},${lat},${lng});node["public_transport"="station"](around:${radius},${lat},${lng}););out center tags 20;`;
  }
  if (category === 'university') {
    return `[out:json][timeout:12];(node["amenity"="university"](around:${radius},${lat},${lng});way["amenity"="university"](around:${radius},${lat},${lng});node["amenity"="college"](around:${radius},${lat},${lng});way["amenity"="college"](around:${radius},${lat},${lng}););out center tags 20;`;
  }
  if (category === 'generic') {
    return `[out:json][timeout:12];(node["name"](around:${radius},${lat},${lng});way["name"](around:${radius},${lat},${lng}););out center tags 20;`;
  }
  return `[out:json][timeout:12];(node["amenity"="${osm}"](around:${radius},${lat},${lng});way["amenity"="${osm}"](around:${radius},${lat},${lng}););out center tags 20;`;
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
    tags: Object.keys(element.tags || {}).slice(0, 6),
    description_vi: 'Lấy từ OpenStreetMap; nếu tên còn thiếu thì cộng đồng chưa ghi kỹ.'
  };
}

export async function searchPlaces(type, lat = HCM_CENTER[1], lng = HCM_CENTER[0], radius = 2500) {
  const category = normalizeCategory(type);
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
    return { places, source: 'overpass', error: null };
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
