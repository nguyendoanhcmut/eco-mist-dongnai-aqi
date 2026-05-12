const MOCK_WEATHER = {
  temp: 32,
  humidity: 74,
  wind_speed: 2.6,
  wind_dir: 170,
  description: 'nắng nóng, có lúc oi',
  icon: '01d',
  uv_index: 7,
  aqi: 112,
  pm25: 33,
  pm10: 58,
  no2: 24,
  o3: 42,
  co: 520,
  source: 'mock'
};

function safeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function openMeteoAqiToLabel(aqi) {
  if (aqi <= 50) return 'không khí tốt';
  if (aqi <= 100) return 'không khí vừa phải';
  if (aqi <= 150) return 'không khí kém cho nhóm nhạy cảm';
  if (aqi <= 200) return 'không khí xấu';
  return 'không khí rất xấu';
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Open-Meteo trả mã ${response.status}`);
  return response.json();
}

export async function getAirQuality(lat, lng) {
  try {
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide&timezone=auto`;
    const data = await fetchJson(url);
    const current = data.current || {};
    const aqi = Math.round(safeNumber(current.us_aqi, MOCK_WEATHER.aqi));

    return {
      aqi,
      pm25: Math.round(safeNumber(current.pm2_5, MOCK_WEATHER.pm25)),
      pm10: Math.round(safeNumber(current.pm10, MOCK_WEATHER.pm10)),
      no2: Math.round(safeNumber(current.nitrogen_dioxide, MOCK_WEATHER.no2)),
      o3: Math.round(safeNumber(current.ozone, MOCK_WEATHER.o3)),
      co: Math.round(safeNumber(current.carbon_monoxide, MOCK_WEATHER.co)),
      description: openMeteoAqiToLabel(aqi),
      source: 'open-meteo'
    };
  } catch (error) {
    return { ...MOCK_WEATHER, note: `AQI live lỗi: ${error.message}. Đang dùng dữ liệu demo TP.HCM.` };
  }
}

export async function getWeather(lat, lng) {
  try {
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,uv_index&timezone=auto`;
    const [weatherData, airQuality] = await Promise.all([fetchJson(weatherUrl), getAirQuality(lat, lng)]);
    const current = weatherData.current || {};

    return {
      ...airQuality,
      temp: Math.round(safeNumber(current.temperature_2m, MOCK_WEATHER.temp)),
      humidity: Math.round(safeNumber(current.relative_humidity_2m, MOCK_WEATHER.humidity)),
      wind_speed: Number(safeNumber(current.wind_speed_10m, MOCK_WEATHER.wind_speed).toFixed(1)),
      wind_dir: Math.round(safeNumber(current.wind_direction_10m, MOCK_WEATHER.wind_dir)),
      uv_index: Number(safeNumber(current.uv_index, MOCK_WEATHER.uv_index).toFixed(1)),
      icon: MOCK_WEATHER.icon,
      source: airQuality.source === 'open-meteo' ? 'open-meteo' : 'mock'
    };
  } catch (error) {
    return { ...MOCK_WEATHER, note: `Thời tiết live lỗi: ${error.message}. Đang dùng dữ liệu demo TP.HCM.` };
  }
}

function pickRouteSamples(coordinates = []) {
  const valid = coordinates.filter((point) => Array.isArray(point) && point.length >= 2);
  if (valid.length <= 8) return valid;

  const sampleCount = Math.min(8, Math.max(5, Math.ceil(valid.length / 12)));
  const lastIndex = valid.length - 1;
  return Array.from({ length: sampleCount }, (_, index) => valid[Math.round((index * lastIndex) / (sampleCount - 1))]);
}

export async function getEnvironmentAlongRoute(coordinates = []) {
  const sampledCoordinates = pickRouteSamples(coordinates);
  const samples = await Promise.all(sampledCoordinates.map(async ([lng, lat], index) => {
    const weather = await getWeather(lat, lng);
    return {
      index,
      lat,
      lng,
      temp: weather.temp,
      humidity: weather.humidity,
      wind_speed: weather.wind_speed,
      uv_index: weather.uv_index,
      aqi: weather.aqi,
      pm25: weather.pm25,
      pm10: weather.pm10,
      no2: weather.no2,
      o3: weather.o3,
      source: weather.source
    };
  }));

  const avg = (field, fallback = 0) => {
    if (!samples.length) return fallback;
    return Number((samples.reduce((sum, sample) => sum + safeNumber(sample[field], fallback), 0) / samples.length).toFixed(1));
  };

  return {
    avgTemp: avg('temp', MOCK_WEATHER.temp),
    avgPM25: avg('pm25', MOCK_WEATHER.pm25),
    avgUV: avg('uv_index', MOCK_WEATHER.uv_index),
    avgAQI: avg('aqi', MOCK_WEATHER.aqi),
    samples
  };
}

export async function getRouteAQI(routeGeometry) {
  const environment = await getEnvironmentAlongRoute(routeGeometry?.coordinates || []);
  return Math.round(environment.avgAQI || MOCK_WEATHER.aqi);
}
