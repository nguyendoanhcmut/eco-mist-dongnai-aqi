const OPEN_METEO_AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'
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

export async function fetchAqi(points) {
  if (!Array.isArray(points) || points.length === 0) return []

  const fallback = points.map((point) => ({
    id: point.id,
    aqi: null,
    pm25: null,
    pm10: null,
  }))

  const validPoints = points.filter(isValidCoordinate)
  if (validPoints.length === 0) return fallback

  try {
    // Open-Meteo expects matching comma-separated arrays: latitude[i] pairs with longitude[i].
    // Keep this order identical to validPoints so response[index] maps back to the same station id.
    const params = new URLSearchParams({
      latitude: validPoints.map((point) => point.lat).join(','),
      longitude: validPoints.map((point) => point.lng).join(','),
      current: 'us_aqi,pm2_5,pm10',
      timezone: 'Asia/Ho_Chi_Minh',
    })

    const response = await withTimeout(`${OPEN_METEO_AIR_QUALITY_URL}?${params.toString()}`)

    if (!response.ok) {
      throw new Error(`Open-Meteo request failed with ${response.status}`)
    }

    const payload = await response.json()
    const stationPayloads = normalizeCurrentPayload(payload)
    const liveById = new Map(validPoints.map((point, index) => {
      const current = stationPayloads[index]?.current

      if (!current) {
        return [point.id, { id: point.id, aqi: null, pm25: null, pm10: null }]
      }

      return [point.id, {
        id: point.id,
        aqi: current.us_aqi ?? null,
        pm25: current.pm2_5 ?? null,
        pm10: current.pm10 ?? null,
      }]
    }))

    return points.map((point) => (
      liveById.get(point.id) ?? { id: point.id, aqi: null, pm25: null, pm10: null }
    ))
  } catch (error) {
    console.warn('Không thể tải dữ liệu AQI realtime:', error)
    return fallback
  }
}
