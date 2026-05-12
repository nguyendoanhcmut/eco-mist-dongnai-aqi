export const HCM_CENTER = [106.7009, 10.7769];
export const HANOI_CENTER = HCM_CENTER; // alias for backward compat

export const API_CONFIG = {
  osrm: 'https://router.project-osrm.org/route/v1',
  overpass: 'https://overpass-api.de/api/interpreter',
  openMeteoWeather: 'https://api.open-meteo.com/v1/forecast',
  openMeteoAir: 'https://air-quality-api.open-meteo.com/v1/air-quality',
  cliProxy: 'http://127.0.0.1:8317/v1/chat/completions',
  cliProxyKey: 'sk-cliproxy-local-key-1',
  cliModel: 'gpt-5.5-medium',
  mapStyle: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json'
};

export const USER_LOCATION = { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn', fallback: true };

export function getUserLocation() {
  return Promise.resolve({ ...USER_LOCATION });
}
