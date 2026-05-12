import { API_CONFIG, USER_LOCATION } from '../config.js';
import { getEnvironmentAlongRoute } from './weatherService.js';
import { getGreenScore } from './greenScoreService.js';

function formatDistance(meters) { return `${(meters / 1000).toFixed(1)} km`; }
function formatDuration(seconds) { return `${Math.round(seconds / 60)} phút`; }

const HCM_CENTER = { lat: 10.7769, lng: 106.7009 };

const fallbackFast = [
  [106.7009, 10.7769], [106.7035, 10.7778], [106.7072, 10.7793], [106.7108, 10.7816], [106.7148, 10.7842], [106.7191, 10.7869], [106.7218, 10.7893]
];
const fallbackCool = [
  [106.7009, 10.7769], [106.6988, 10.7799], [106.6997, 10.7834], [106.7030, 10.7865], [106.7082, 10.7887], [106.7140, 10.7896], [106.7188, 10.7894], [106.7218, 10.7893]
];

function comfortLabel(score) {
  if (score >= 80) return 'Rất dễ chịu';
  if (score >= 65) return 'Dễ chịu';
  if (score >= 45) return 'Tạm ổn';
  return 'Nên cân nhắc';
}

function normalizePreference(preference = 'fastest') {
  const value = String(preference || '').toLowerCase();
  if (['cool', 'coolest', 'comfort', 'comfortable', 'mat', 'mát', 'thoang', 'thoáng'].some((key) => value.includes(key))) return 'coolest';
  return 'fastest';
}

function calculateComfortScore(environment, route, greenScore = 0) {
  const aqiPenalty = Math.min(45, (environment.avgAQI || 0) * 0.22);
  const pm25Penalty = Math.min(25, (environment.avgPM25 || 0) * 0.55);
  const uvPenalty = Math.min(18, (environment.avgUV || 0) * 1.6);
  const heatPenalty = Math.max(0, (environment.avgTemp || 30) - 30) * 2.2;
  const durationPenalty = Math.min(10, (route.duration || 0) / 900);
  const greenBonus = Math.min(20, greenScore * 0.2);
  return Math.max(0, Math.min(100, Math.round(100 - aqiPenalty - pm25Penalty - uvPenalty - heatPenalty - durationPenalty + greenBonus)));
}

async function enrichComfort(route) {
  const coordinates = route.geometry?.coordinates || [];
  const [environment, greenScore] = await Promise.all([
    getEnvironmentAlongRoute(coordinates),
    getGreenScore(coordinates)
  ]);
  const comfortScore = calculateComfortScore(environment, route, greenScore);
  return {
    ...route,
    aqiAverage: Math.round(environment.avgAQI || route.aqiAverage || 0),
    environment,
    greenScore,
    comfortScore,
    comfortLabel: comfortLabel(comfortScore)
  };
}

async function fallbackRoutes(toLat, toLng, preference = 'fastest') {
  const targetLat = toLat || HCM_CENTER.lat;
  const targetLng = toLng || HCM_CENTER.lng;
  const fast = [...fallbackFast.slice(0, -1), [targetLng, targetLat]];
  const cool = [...fallbackCool.slice(0, -1), [targetLng, targetLat]];
  const routes = [
    { id: 'fastest', label: 'Tuyến nhanh', color: '#c5a55a', geometry: { type: 'LineString', coordinates: fast }, duration: 1080, distance: 5200, durationText: '18 phút', distanceText: '5.2 km', aqiAverage: 132, source: 'fallback' },
    { id: 'coolest', label: 'Tuyến mát', color: '#c5a55a', geometry: { type: 'LineString', coordinates: cool }, duration: 1500, distance: 6100, durationText: '25 phút', distanceText: '6.1 km', aqiAverage: 104, source: 'fallback' }
  ];
  const enriched = await Promise.all(routes.map(enrichComfort));
  return [pickOptimalRoute(enriched, preference)];
}

async function fetchOsrmRoute(fromLat, fromLng, toLat, toLng, extra = '') {
  const url = `${API_CONFIG.osrm}/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson&steps=true${extra}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`OSRM trả mã ${response.status}`);
  const data = await response.json();
  if (data.code !== 'Ok' || !data.routes?.length) throw new Error('OSRM không tìm được đường');
  return data.routes;
}

function pickOptimalRoute(routes, preference = 'fastest') {
  if (!routes.length) return null;
  if (normalizePreference(preference) === 'coolest') {
    return [...routes].sort((a, b) => (b.comfortScore - a.comfortScore) || (a.duration - b.duration))[0];
  }
  return [...routes].sort((a, b) => (a.duration - b.duration) || (b.comfortScore - a.comfortScore))[0];
}

export async function getRoute(fromLat, fromLng, toLat, toLng) {
  const [route] = await fetchOsrmRoute(fromLat, fromLng, toLat, toLng);
  return { geometry: route.geometry, duration: route.duration, distance: route.distance, durationText: formatDuration(route.duration), distanceText: formatDistance(route.distance), steps: route.legs?.[0]?.steps || [] };
}

export async function getAlternativeRoutes(toLat = HCM_CENTER.lat, toLng = HCM_CENTER.lng, fromLat = USER_LOCATION.lat, fromLng = USER_LOCATION.lng, preference = 'fastest') {
  try {
    const routes = await fetchOsrmRoute(fromLat, fromLng, toLat, toLng, '&alternatives=2');
    const normalized = routes.slice(0, 2).map((route, index) => ({
      id: index === 0 ? 'fastest' : 'coolest',
      label: index === 0 ? 'Tuyến nhanh' : 'Tuyến mát',
      color: '#c5a55a',
      geometry: route.geometry,
      duration: route.duration,
      distance: route.distance,
      durationText: formatDuration(route.duration),
      distanceText: formatDistance(route.distance),
      steps: route.legs?.[0]?.steps || [],
      aqiAverage: index === 0 ? 132 : 108,
      source: 'osrm'
    }));
    const enriched = await Promise.all(normalized.map(enrichComfort));
    const optimal = pickOptimalRoute(enriched, preference);
    return optimal ? [optimal] : [];
  } catch (error) {
    console.warn('OSRM lỗi, dùng tuyến fallback TP.HCM:', error);
    return fallbackRoutes(toLat, toLng, preference);
  }
}
