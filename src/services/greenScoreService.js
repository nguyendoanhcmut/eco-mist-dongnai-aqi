import { API_CONFIG } from '../config.js';

// Buffer radius around route sample points to search for green features (meters)
const GREEN_BUFFER_M = 150;
const MAX_SAMPLES = 6;

function toCount(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function parseCountTags(tags = {}) {
  const total = toCount(tags.total);
  if (total !== null) return total;

  const parts = ['nodes', 'ways', 'relations'].map((key) => toCount(tags[key]));
  if (parts.every((count) => count === null)) return null;
  return parts.reduce((sum, count) => sum + (count || 0), 0);
}

function tagMatches(value, matches) {
  return matches.includes(String(value || '').toLowerCase());
}

function greenTagWeight(element = {}) {
  if (element.type === 'count') return parseCountTags(element.tags) ?? 0;

  const tags = element.tags || {};
  let weight = 0;

  if (tags.natural === 'tree') weight += 1.5;
  if (tags.natural === 'tree_row') weight += 5;
  if (tagMatches(tags.natural, ['wood', 'forest'])) weight += 8;
  if (tagMatches(tags.landuse, ['forest', 'grass', 'meadow', 'recreation_ground', 'village_green'])) weight += 6;
  if (tagMatches(tags.leisure, ['park', 'garden', 'nature_reserve'])) weight += 7;
  if (tagMatches(tags.tree_lined, ['yes', 'both', 'left', 'right'])) weight += 4;
  if (tagMatches(tags.shade, ['yes', 'tree', 'trees'])) weight += 3;

  return weight;
}

function parseGreenFeatureCount(data = {}) {
  const elements = Array.isArray(data.elements) ? data.elements : [];
  return elements.reduce((sum, element) => sum + greenTagWeight(element), 0);
}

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
      way["natural"~"^(wood|forest)$"](around:${radiusM},${lat},${lng});
      relation["natural"~"^(wood|forest)$"](around:${radiusM},${lat},${lng});
      way["landuse"="forest"](around:${radiusM},${lat},${lng});
      way["landuse"~"^(grass|meadow|recreation_ground|village_green)$"](around:${radiusM},${lat},${lng});
      relation["landuse"~"^(forest|grass|meadow|recreation_ground|village_green)$"](around:${radiusM},${lat},${lng});
      way["leisure"="park"](around:${radiusM},${lat},${lng});
      relation["leisure"~"^(park|garden|nature_reserve)$"](around:${radiusM},${lat},${lng});
      way["leisure"~"^(garden|nature_reserve)$"](around:${radiusM},${lat},${lng});
      way["tree_lined"~"^(yes|both|left|right)$"](around:${radiusM},${lat},${lng});
      way["shade"~"^(yes|tree|trees)$"](around:${radiusM},${lat},${lng});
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
    return parseGreenFeatureCount(data);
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
