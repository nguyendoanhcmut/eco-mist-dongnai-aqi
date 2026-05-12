import { API_CONFIG } from '../config.js'

const OPEN_METEO_AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'
const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const REQUEST_TIMEOUT_MS = 10000

function withTimeout(url, options = {}) {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  return fetch(url, {
    ...options,
    signal: controller.signal,
  }).finally(() => window.clearTimeout(timeoutId))
}

function normalizeCurrentPayload(payload) {
  if (Array.isArray(payload)) return payload
  return [payload]
}

function isValidCoordinate(point) {
  return (
    Number.isFinite(point?.lat)
    && Number.isFinite(point?.lng)
    && point.lat >= -90
    && point.lat <= 90
    && point.lng >= -180
    && point.lng <= 180
  )
}

function fallbackFor(points) {
  return points.map((point) => ({
    id: point.id,
    aqi: null,
    pm25: null,
    pm10: null,
    temp: null,
    wind: null,
  }))
}

async function fetchCurrentAirQuality(validPoints) {
  const params = new URLSearchParams({
    latitude: validPoints.map((point) => point.lat).join(','),
    longitude: validPoints.map((point) => point.lng).join(','),
    current: 'us_aqi,pm2_5,pm10',
    timezone: 'Asia/Ho_Chi_Minh',
  })

  const response = await withTimeout(`${OPEN_METEO_AIR_QUALITY_URL}?${params.toString()}`)

  if (!response.ok) {
    throw new Error(`Open-Meteo AQI lỗi ${response.status}`)
  }

  return normalizeCurrentPayload(await response.json())
}

async function fetchCurrentWeather(validPoints) {
  const params = new URLSearchParams({
    latitude: validPoints.map((point) => point.lat).join(','),
    longitude: validPoints.map((point) => point.lng).join(','),
    current: 'temperature_2m,wind_speed_10m',
    wind_speed_unit: 'kmh',
    timezone: 'Asia/Ho_Chi_Minh',
  })

  const response = await withTimeout(`${OPEN_METEO_FORECAST_URL}?${params.toString()}`)

  if (!response.ok) {
    throw new Error(`Open-Meteo thời tiết lỗi ${response.status}`)
  }

  return normalizeCurrentPayload(await response.json())
}

export async function fetchAqi(points) {
  if (!Array.isArray(points) || points.length === 0) return []

  const fallback = fallbackFor(points)
  const validPoints = points.filter(isValidCoordinate)
  if (validPoints.length === 0) return fallback

  try {
    // Open-Meteo expects matching comma-separated arrays: latitude[i] pairs with longitude[i].
    // Keep this order identical to validPoints so response[index] maps back to the same station id.
    const [airQualityPayloads, weatherPayloads] = await Promise.all([
      fetchCurrentAirQuality(validPoints),
      fetchCurrentWeather(validPoints),
    ])

    const liveById = new Map(validPoints.map((point, index) => {
      const air = airQualityPayloads[index]?.current
      const weather = weatherPayloads[index]?.current

      return [point.id, {
        id: point.id,
        aqi: air?.us_aqi ?? null,
        pm25: air?.pm2_5 ?? null,
        pm10: air?.pm10 ?? null,
        temp: weather?.temperature_2m ?? null,
        wind: weather?.wind_speed_10m ?? null,
      }]
    }))

    return points.map((point) => (
      liveById.get(point.id) ?? { id: point.id, aqi: null, pm25: null, pm10: null, temp: null, wind: null }
    ))
  } catch (error) {
    console.warn('Không thể tải dữ liệu realtime Open-Meteo:', error)
    return fallback
  }
}

function classifyPollutant(pm25, pm10) {
  if (Number(pm25 || 0) >= Number(pm10 || 0) * 0.45) return 'PM2.5';
  return 'PM10';
}

function byIndex(value, index) {
  if (Array.isArray(value)) return value[index];
  return value;
}

export async function fetchAqiForMarkers(markers = []) {
  if (!markers.length) return [];

  const params = new URLSearchParams({
    latitude: markers.map((marker) => marker.lat).join(','),
    longitude: markers.map((marker) => marker.lng).join(','),
    current: 'us_aqi,pm2_5,pm10',
    timezone: 'auto'
  });

  const response = await fetch(`${API_CONFIG.openMeteoAir}?${params.toString()}`);
  if (!response.ok) throw new Error(`Open-Meteo AQI trả mã ${response.status}`);
  const payload = await response.json();
  const results = Array.isArray(payload) ? payload : [payload];

  return markers.map((marker, index) => {
    const item = results[index] || results[0] || {};
    const current = item.current || {};
    const aqi = byIndex(current.us_aqi, index);
    const pm25 = byIndex(current.pm2_5, index);
    const pm10 = byIndex(current.pm10, index);

    if (aqi === null || aqi === undefined) return { ...marker, live: false };

    return {
      ...marker,
      aqi: Math.round(Number(aqi)),
      pm25: pm25 === null || pm25 === undefined ? marker.pm25 : Number(pm25),
      pm10: pm10 === null || pm10 === undefined ? marker.pm10 : Number(pm10),
      pollutant: classifyPollutant(pm25, pm10),
      live: true,
      time: current.time || item.current?.time || new Date().toISOString()
    };
  });
}

export function mergeLiveAqiMarkers(baseMarkers = [], liveMarkers = []) {
  const liveById = new Map(liveMarkers.map((marker) => [marker.id, marker]));
  return baseMarkers.map((marker) => ({ ...marker, ...(liveById.get(marker.id) || { live: false }) }));
}
