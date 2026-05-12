import test from 'node:test';
import assert from 'node:assert/strict';
import { createValidationSnapshot, sanitizeValidationEvent } from './validationDebug.js';

function routeFixture(overrides = {}) {
  return {
    id: 'cool-candidate-1',
    label: 'Tuyến mát 1',
    color: '#61d394',
    source: 'osrm',
    geometry: {
      type: 'LineString',
      coordinates: [[106.7009, 10.7769], [106.696, 10.776], [106.6925, 10.7757]],
    },
    duration: 520,
    distance: 1500,
    durationText: '9 phút',
    distanceText: '1.5 km',
    steps: [{ name: 'Nam Kỳ Khởi Nghĩa' }],
    aqiAverage: 48,
    environment: { avgAQI: 48, avgPM25: 9, avgTemp: 28, avgUV: 3 },
    greenScore: 72,
    comfortScore: 81,
    comfortLabel: 'mát vừa',
    mode: 'cool-candidate',
    candidateRank: 1,
    detourRatio: { distance: 1.08, duration: 1.12 },
    ...overrides,
  };
}

test('validation snapshot exposes fresh-state and shared route contract summaries without raw secrets', () => {
  const firstRoute = routeFixture();
  const secondRoute = routeFixture({ id: 'cool-candidate-2', candidateRank: 2, comfortScore: 76 });
  const secretEvent = sanitizeValidationEvent({
    type: 'tool_result',
    toolName: 'get_route',
    origin: { lat: 10.7769, lng: 106.7009 },
    destination: { lat: 10.7757, lng: 106.6925 },
    routeCount: 1,
    routes: [firstRoute],
    authorization: 'Bearer should-not-leak',
    error: 'Bearer abc.def token=super-secret',
  });

  const snapshot = createValidationSnapshot({
    userLocation: { lat: 10.7769001, lng: 106.7009002 },
    mapCenter: [106.7009002, 10.7769001],
    places: [
      { id: 'tao-dan-park', name: 'Công viên Tao Đàn', type: 'park', district: 'Quận 1', lat: 10.7757, lng: 106.6925, tags: ['cây xanh', 'đi bộ'], description_vi: 'Công viên trung tâm.' },
      { id: 'gia-dinh-park', name: 'Công viên Gia Định', type: 'park', district: 'Gò Vấp', lat: 10.8134, lng: 106.675, tags: ['cây xanh', 'rộng'], description_vi: 'Mảng xanh gần sân bay.' },
    ],
    selectedPlace: { id: 'tao-dan-park', name: 'Công viên Tao Đàn', type: 'park', district: 'Quận 1', lat: 10.7757, lng: 106.6925, tags: ['cây xanh', 'đi bộ'], description_vi: 'Công viên trung tâm.' },
    routes: [firstRoute],
    routeCandidates: [firstRoute, secondRoute],
    weather: { temp: 28, aqi: 42, uv_index: 3, source: 'mock' },
    userMemory: 'likes shade',
    userPins: [{ id: 'pin-1', label: 'private note' }],
    validationEvents: [secretEvent],
  });

  assert.deepEqual(snapshot.userLocation, { lat: 10.7769, lng: 106.7009 });
  assert.deepEqual(snapshot.mapCenter, [106.7009, 10.7769]);
  assert.equal(snapshot.state.routeCandidateCount, 2);
  assert.equal(snapshot.state.memoryPresent, true);
  assert.equal(snapshot.state.pinCount, 1);
  assert.deepEqual(snapshot.routes[0].missingKeys, []);
  assert.equal(snapshot.routes[0].requiredKeys.length, 15);
  assert.deepEqual(snapshot.routeCandidates.map((route) => route.mode), ['cool-candidate', 'cool-candidate']);
  assert.equal(snapshot.validationEvents[0].error.includes('super-secret'), false);

  const serialized = JSON.stringify(snapshot);
  assert.equal(serialized.includes('should-not-leak'), false);
  assert.equal(serialized.includes('super-secret'), false);
  assert.equal(serialized.includes('private note'), false);
});
