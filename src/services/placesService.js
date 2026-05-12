import { API_CONFIG } from '../config.js';
import { fallbackPlaces, PLACE_CATEGORIES } from '../data/hcmPlaces.js';

const HCM_CENTER = [106.7009, 10.7769];
const osmTypeByCategory = Object.fromEntries(PLACE_CATEGORIES.map((item) => [item.id, item.osm]));

function buildOverpassQuery(type, lat, lng, radius) {
  const osm = osmTypeByCategory[type] || 'restaurant';
  if (type === 'park') {
    return `[out:json][timeout:12];(node["leisure"="park"](around:${radius},${lat},${lng});way["leisure"="park"](around:${radius},${lat},${lng});node["amenity"="park"](around:${radius},${lat},${lng}););out center tags 20;`;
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
  try {
    const response = await fetch(API_CONFIG.overpass, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: new URLSearchParams({ data: buildOverpassQuery(type, lat, lng, radius) })
    });
    if (!response.ok) throw new Error(`Overpass trả mã ${response.status}`);
    const data = await response.json();
    const places = (data.elements || []).map((element) => normalizePlace(element, type)).filter(Boolean);
    if (!places.length) throw new Error('Overpass không tìm thấy địa điểm gần đây');
    return { places, source: 'overpass', error: null };
  } catch (error) {
    return {
      places: fallbackPlaces(type),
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
