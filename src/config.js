export const HCM_CENTER = [106.7009, 10.7769];
export const HANOI_CENTER = HCM_CENTER; // alias for backward compat
export const AGENT_CHAT_PROXY_PATH = '/v1/chat/completions';

export function resolveAgentChatEndpoint(env = import.meta.env) {
  const configuredEndpoint = env?.VITE_AGENT_CHAT_ENDPOINT?.trim();
  return configuredEndpoint || AGENT_CHAT_PROXY_PATH;
}

export const API_CONFIG = {
  osrm: 'https://router.project-osrm.org/route/v1',
  overpass: 'https://overpass-api.de/api/interpreter',
  openMeteoWeather: 'https://api.open-meteo.com/v1/forecast',
  openMeteoAir: 'https://air-quality-api.open-meteo.com/v1/air-quality',
  cliProxy: resolveAgentChatEndpoint(),
  cliProxyKey: 'sk-cliproxy-local-key-1',
  cliModel: 'gpt-5.5-medium',
  mapStyle: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json'
};

export const DEFAULT_DEMO_ORIGIN = {
  id: 'ga-metro-thao-dien',
  lat: 10.8012,
  lng: 106.7406,
  label: 'Ga Metro Thảo Điền',
  source: 'default',
  fallback: true,
};

export const DEFAULT_DEMO_DESTINATION = {
  id: 'dh-bach-khoa-ly-thuong-kiet',
  lat: 10.7724,
  lng: 106.6578,
  label: 'ĐH Bách Khoa TP.HCM cơ sở Lý Thường Kiệt',
  source: 'default',
};

export const USER_LOCATION = DEFAULT_DEMO_ORIGIN;

export function getUserLocation() {
  return Promise.resolve({ ...USER_LOCATION });
}
