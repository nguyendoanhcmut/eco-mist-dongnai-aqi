import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENT_TOOLS, executeToolCall, sendHermesMessage } from './hermesAgent.js';

const DESTINATION_A = {
  id: 'le-van-tam-park',
  name: 'Công viên Lê Văn Tám',
  lat: 10.7905,
  lng: 106.6931,
};

const DESTINATION_B = {
  id: 'tao-dan-park',
  name: 'Công viên Tao Đàn',
  lat: 10.7757,
  lng: 106.6925,
};

function routeFor(destination) {
  return {
    id: `route-to-${destination.id}`,
    label: `Tuyến tới ${destination.name}`,
    source: 'osrm',
    geometry: {
      type: 'LineString',
      coordinates: [[106.7009, 10.7769], [destination.lng, destination.lat]],
    },
    duration: 480,
    distance: 1400,
    durationText: '8 phút',
    distanceText: '1.4 km',
    steps: [],
    aqiAverage: 42,
    environment: [],
    greenScore: 72,
    comfortScore: 81,
    comfortLabel: 'Dễ chịu',
    destinationId: destination.id,
  };
}

function jsonResponse(data, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    async json() {
      return data;
    },
  };
}

test('executeToolCall get_route dispatches direct App callback with empty context routes', async () => {
  let callCount = 0;
  const callbackRoute = routeFor(DESTINATION_B);

  const result = await executeToolCall(
    'get_route',
    { placeName: DESTINATION_B.name, preference: 'coolest' },
    {
      async get_route(args) {
        callCount += 1;
        assert.equal(args.placeName, DESTINATION_B.name);
        return { routes: [callbackRoute], selectedPlace: DESTINATION_B, preference: args.preference };
      },
    },
    { routes: [] },
  );

  assert.equal(callCount, 1);
  assert.equal(result.ok, true);
  assert.equal(result.source, undefined);
  assert.equal(result.result.routes.length, 1);
  assert.equal(result.result.routes[0].id, callbackRoute.id);
});

test('executeToolCall get_route uses callback result instead of stale context route', async () => {
  let requestedDestination = null;
  const staleRoute = routeFor(DESTINATION_A);
  const freshRoute = routeFor(DESTINATION_B);

  const result = await executeToolCall(
    'get_route',
    { placeName: DESTINATION_B.name, toLat: DESTINATION_B.lat, toLng: DESTINATION_B.lng, preference: 'coolest' },
    {
      async get_route(args) {
        requestedDestination = args.placeName;
        return { routes: [freshRoute], selectedPlace: DESTINATION_B, preference: args.preference };
      },
    },
    { routes: [staleRoute], selectedPlace: DESTINATION_A },
  );

  assert.equal(requestedDestination, DESTINATION_B.name);
  assert.equal(result.ok, true);
  assert.equal(result.result.routes.length, 1);
  assert.equal(result.result.routes[0].destinationId, DESTINATION_B.id);
  assert.notEqual(result.result.routes[0].destinationId, DESTINATION_A.id);
  assert.equal(result.result.routes[0].id, freshRoute.id);
});

test('sendHermesMessage get_route tool call returns useful route reply from callback data', async () => {
  const originalFetch = globalThis.fetch;
  const freshRoute = routeFor(DESTINATION_B);
  const staleRoute = routeFor(DESTINATION_A);
  const toolMessages = [];
  let callbackCount = 0;
  let requestCount = 0;

  globalThis.fetch = async (url, options) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    const body = JSON.parse(options.body);
    requestCount += 1;

    if (requestCount === 1) {
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-route-tao-dan',
              type: 'function',
              function: {
                name: 'get_route',
                arguments: JSON.stringify({ placeName: DESTINATION_B.name, preference: 'coolest' }),
              },
            }],
          },
        }],
      });
    }

    toolMessages.push(...body.messages.filter((message) => message.role === 'tool'));
    return jsonResponse({
      choices: [{
        message: {
          content: 'Tuyến mát tới Công viên Tao Đàn dài 1.4 km, khoảng 8 phút, độ dễ chịu 81/100.',
        },
      }],
    });
  };

  try {
    const reply = await sendHermesMessage(
      'Tìm đường mát tới Công viên Tao Đàn',
      [],
      { routes: [staleRoute], selectedPlace: DESTINATION_A },
      {
        async get_route(args) {
          callbackCount += 1;
          assert.equal(args.placeName, DESTINATION_B.name);
          return { routes: [freshRoute], selectedPlace: DESTINATION_B, preference: args.preference };
        },
      },
    );

    assert.equal(callbackCount, 1);
    assert.equal(requestCount, 2);
    assert.match(reply, /Công viên Tao Đàn/);
    assert.match(reply, /1\.4 km|8 phút|81\/100/);

    const routeToolResult = JSON.parse(toolMessages[0].content);
    assert.equal(routeToolResult.result.routes.length, 1);
    assert.equal(routeToolResult.result.routes[0].destinationId, DESTINATION_B.id);
    assert.notEqual(routeToolResult.result.routes[0].destinationId, DESTINATION_A.id);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('sendHermesMessage falls back to local get_route dispatch when CLIProxy is unavailable', async () => {
  const originalFetch = globalThis.fetch;
  const freshRoute = routeFor(DESTINATION_B);
  let callbackCount = 0;

  globalThis.fetch = async () => {
    throw new Error('Failed to fetch');
  };

  try {
    const reply = await sendHermesMessage(
      'Tìm đường mát tới Công viên Tao Đàn',
      [],
      { places: [DESTINATION_A, DESTINATION_B], routes: [], selectedPlace: null },
      {
        async get_route(args) {
          callbackCount += 1;
          assert.equal(args.placeName, DESTINATION_B.name);
          assert.equal(args.preference, 'coolest');
          return { routes: [freshRoute], selectedPlace: DESTINATION_B, preference: args.preference };
        },
      },
    );

    assert.equal(callbackCount, 1);
    assert.match(reply, /Công viên Tao Đàn/);
    assert.match(reply, /1\.4 km|8 phút|81\/100/);
    assert.doesNotMatch(reply, /CLIProxy đang ngủ quên/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Agent route tool schema allows contextual routing without forced preference prompting', () => {
  const getRouteTool = AGENT_TOOLS.find((tool) => tool.function?.name === 'get_route')?.function;
  const navigateTool = AGENT_TOOLS.find((tool) => tool.function?.name === 'navigate_map')?.function;

  assert.ok(getRouteTool);
  assert.ok(navigateTool);
  assert.doesNotMatch(getRouteTool.description, /ask\/choose|ask.*preference|choose.*fastest|nhanh.*mát/i);
  assert.equal(getRouteTool.parameters.required.length, 0);
  assert.equal(navigateTool.parameters.required.length, 0);
  assert.deepEqual(getRouteTool.parameters.properties.preference.enum.includes('coolest'), true);
  assert.deepEqual(getRouteTool.parameters.properties.preference.enum.includes('mát'), true);
});

test('clear route request with known destination dispatches without asking route type', async () => {
  const originalFetch = globalThis.fetch;
  const freshRoute = routeFor(DESTINATION_B);
  let callbackCount = 0;

  globalThis.fetch = async () => {
    throw new Error('CLIProxy should not be needed for deterministic clear route dispatch');
  };

  try {
    const reply = await sendHermesMessage(
      'Tìm đường tới Công viên Tao Đàn',
      [],
      { places: [DESTINATION_A, DESTINATION_B], routes: [], selectedPlace: null },
      {
        async get_route(args) {
          callbackCount += 1;
          assert.equal(args.placeName, DESTINATION_B.name);
          assert.equal(args.preference, 'fastest');
          return { routes: [freshRoute], selectedPlace: DESTINATION_B, preference: args.preference };
        },
      },
    );

    assert.equal(callbackCount, 1);
    assert.match(reply, /Công viên Tao Đàn/);
    assert.doesNotMatch(reply, /nhanh.*mát|mát.*nhanh|fastest|coolest|chọn.*tuyến|loại tuyến/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ambiguous route intent asks one subtle destination follow-up without route execution', async () => {
  const originalFetch = globalThis.fetch;
  let callbackCount = 0;

  globalThis.fetch = async () => {
    throw new Error('CLIProxy unavailable');
  };

  try {
    const reply = await sendHermesMessage(
      'Tìm đường giúp tôi',
      [],
      { places: [], routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A },
      {
        async get_route() {
          callbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
      },
    );

    assert.equal(callbackCount, 0);
    assert.match(reply, /đi đâu|tới đâu|chỗ nào|điểm đến/i);
    assert.doesNotMatch(reply, /nhanh.*mát|mát.*nhanh|fastest|coolest|chọn.*tuyến|loại tuyến/i);
    assert.equal(reply.split(/[.!?。]/).filter((part) => part.trim()).length <= 2, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('sendHermesMessage includes fixed location and curated HCMC place metadata in Agent context', async () => {
  const originalFetch = globalThis.fetch;
  let systemPrompt = '';

  globalThis.fetch = async (url, options) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    const body = JSON.parse(options.body);
    systemPrompt = body.messages.find((message) => message.role === 'system')?.content || '';
    return jsonResponse({
      choices: [{
        message: {
          content: 'Có dữ liệu HCMC rồi, không cần hỏi vị trí.',
        },
      }],
    });
  };

  try {
    const places = [
      { ...DESTINATION_A, type: 'park', district: 'Quận 1', tags: ['cây xanh', 'đi bộ'], description_vi: 'Công viên nhiều bóng mát.' },
      { ...DESTINATION_B, type: 'park', district: 'Quận 3', tags: ['trung tâm', 'rợp cây'], description_vi: 'Mảng xanh trung tâm.' },
    ];

    const reply = await sendHermesMessage(
      'Gợi ý công viên gần đây',
      [],
      {
        places,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
        mapCenter: [106.7009, 10.7769],
      },
      {},
    );

    assert.match(reply, /HCMC|vị trí|dữ liệu/i);
    assert.match(systemPrompt, /10\.7769/);
    assert.match(systemPrompt, /106\.7009/);
    assert.match(systemPrompt, /le-van-tam-park/);
    assert.match(systemPrompt, /tao-dan-park/);
    assert.match(systemPrompt, /Quận 1/);
    assert.match(systemPrompt, /Quận 3/);
    assert.match(systemPrompt, /description_vi|Công viên nhiều bóng mát/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
