import { API_CONFIG } from '../config.js';

// Buffer radius around route sample points to search for green features (meters)
const GREEN_BUFFER_M = 150;
const MAX_SAMPLES = 6;

function pickSamples(coordinates = []) {
  if (coordinates.length <= MAX_SAMPLES) return coordinates;
  const step = Math.floor(coordinates.length / MAX_SAMPLES);
  return Array.from({ length: MAX_SAMPLES }, (_, i) => coordinates[Math.min(i * step, coordinates.length - 1)]);
}

async function countGreenFeatures(lat, lng, radiusM = GREEN_BUFFER_M) {
  const query = `
    [out:json][timeout:8];
    (
      way["natural"="tree_row"](around:${radiusM},${lat},${lng});
      way["landuse"="forest"](around:${radiusM},${lat},${lng});
      way["leisure"="park"](around:${radiusM},${lat},${lng});
      way["tree_lined"="yes"](around:${radiusM},${lat},${lng});
      node["natural"="tree"](around:${radiusM},${lat},${lng});
    );
    out count;
  `;

  try {
    const response = await fetch(API_CONFIG.overpass, {
      method: 'POST',
      body: `data=${encodeURIComponent(query)}`,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        ...(typeof globalThis.window === 'undefined' ? { 'User-Agent': 'MapMatRouteValidation/1.0' } : {})
      },
    });

    if (!response.ok) return 0;
    const data = await response.json();
    return data.elements?.length || 0;
  } catch {
    return 0;
  }
}

export async function getGreenScore(routeCoordinates = []) {
  if (!routeCoordinates.length) return 0;
  const samples = pickSamples(routeCoordinates).filter((point) => Array.isArray(point) && point.length >= 2);
  if (!samples.length) return 0;

  // Query in parallel but with tolerance for failures inside countGreenFeatures.
  const counts = await Promise.all(
    samples.map(([lng, lat]) => countGreenFeatures(lat, lng))
  );

  const totalGreen = counts.reduce((sum, count) => sum + count, 0);
  const avgGreen = totalGreen / samples.length;

  // Normalize: 0 features = 0 score, 10+ features avg = 100 score.
  return Math.min(100, Math.round(avgGreen * 10));
}
